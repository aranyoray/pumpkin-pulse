import type {
  PulseEngine,
  PulseEngineOptions,
  PulseMethod,
  QualityReport,
  RgbFrame,
  RoiMode,
  SampledFrame,
} from './types';
import { analyseFrames } from './dsp/pipeline';
import { medianSmooth } from './dsp/spectral';
import { detectPeaks, isNewBeat } from './dsp/peaks';
import { initialGate, updateGate, type GateState } from './dsp/gate';
import { clamp, mean } from './dsp/math';
import { createEmitter } from './events';
import { RoiSampler } from './roi';

interface MotionSample {
  t: number;
  motion: number;
  exposure: number;
  skinFraction: number;
}

type FrameVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, metadata: unknown) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

export function createPulseEngine(options: PulseEngineOptions): PulseEngine {
  const { video } = options;
  const roi: RoiMode = options.roi ?? 'auto';
  const method: PulseMethod = options.method ?? 'pos';
  const emitter = createEmitter();
  const frameVideo = video as FrameVideo;
  let running = false;
  let stream: MediaStream | undefined;
  let sampler: RoiSampler | undefined;
  let videoFrameHandle: number | undefined;
  let animationHandle: number | undefined;
  let frames: SampledFrame[] = [];
  let motionSamples: MotionSample[] = [];
  let previousCentroid: { x: number; y: number } | undefined;
  let motionEma = 0;
  let bpmHistory: number[] = [];
  let gate: GateState = initialGate();
  let lastProcess = 0;
  let lastBeat = Number.NEGATIVE_INFINITY;

  const schedule = () => {
    if (!running) return;
    if (frameVideo.requestVideoFrameCallback) {
      videoFrameHandle = frameVideo.requestVideoFrameCallback((now) => {
        videoFrameHandle = undefined;
        process(now / 1000);
        schedule();
      });
    } else {
      animationHandle = requestAnimationFrame((now) => {
        animationHandle = undefined;
        process(now / 1000);
        schedule();
      });
    }
  };

  const process = (t: number) => {
    if (!running || !sampler) return;
    const sample = sampler.sample(t * 1000);
    if (sample) {
      frames.push(sample);
      const distance = previousCentroid
        ? Math.hypot(sample.cx - previousCentroid.x, sample.cy - previousCentroid.y)
        : 0;
      motionEma = motionEma * 0.85 + clamp(distance / 0.04) * 0.15;
      previousCentroid = { x: sample.cx, y: sample.cy };
      motionSamples.push({
        t,
        motion: motionEma,
        exposure: sample.brightness,
        skinFraction: sample.skinFraction,
      });
      emitter.emit('frame', sample);
    }

    const cutoff = t - 10;
    frames = frames.filter((frame) => frame.t >= cutoff);
    motionSamples = motionSamples.filter((entry) => entry.t >= t - 1);
    if (t - lastProcess < 0.1 || frames.length < 8) return;
    lastProcess = t;

    const latestRealFrame = [...frames].reverse().find((frame) => !frame.fallback);
    const context = motionSamples.length > 0 && t - motionSamples[motionSamples.length - 1].t < 0.5
      ? {
          motion: mean(motionSamples.map((entry) => entry.motion)),
          exposure: mean(motionSamples.map((entry) => entry.exposure)),
          skinFraction: latestRealFrame ? mean(motionSamples.map((entry) => entry.skinFraction)) : 0,
        }
      : { motion: 1, exposure: 0.5, skinFraction: 0 };

    const analysis = analyseFrames(frames, { method, qualityContext: context });
    const rawBpm = analysis.bpm;
    if (rawBpm !== null) {
      bpmHistory.push(rawBpm);
      bpmHistory = bpmHistory.slice(-5);
    }
    const smoothed = rawBpm === null ? null : medianSmooth(bpmHistory.slice(0, -1), rawBpm);
    gate = updateGate(gate, analysis.quality.total, smoothed, t);
    const report: QualityReport = analysis.quality;

    emitter.emit('quality', report);
    emitter.emit('signal', { raw: analysis.raw, filtered: analysis.filtered, fs: analysis.fs });
    const estimateBpm = smoothed !== null && (analysis.spectral.fit >= 0.18 || analysis.quality.total >= 0.3)
      ? smoothed
      : null;
    emitter.emit('estimate', { bpm: estimateBpm, confidence: report.total });
    emitter.emit('bpm', { bpm: gate.value, confidence: report.total });

    if (gate.value !== null && analysis.t.length > 0) {
      const peaks = detectPeaks(analysis.filtered, analysis.fs, gate.value);
      const windowStart = analysis.t[0];
      for (const peak of peaks) {
        const beatTime = windowStart + peak / analysis.fs;
        if (beatTime > lastBeat && isNewBeat(beatTime, lastBeat, gate.value) && beatTime <= t + 0.02 && beatTime >= t - 0.5) {
          lastBeat = beatTime;
          emitter.emit('beat', { t: beatTime });
        }
      }
    }
  };

  return {
    on: emitter.on,
    async start() {
      if (running) return;
      running = true;
      frames = [];
      motionSamples = [];
      previousCentroid = undefined;
      motionEma = 0;
      bpmHistory = [];
      gate = initialGate();
      lastBeat = Number.NEGATIVE_INFINITY;
      lastProcess = 0;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();
      } catch (error) {
        running = false;
        const message = error instanceof Error ? error.message : 'Camera access failed.';
        emitter.emit('error', { message });
        throw error;
      }

      sampler = new RoiSampler(video, roi);
      const activeSampler = sampler;
      schedule();
      void activeSampler.init().then((warnings) => {
        if (!running || sampler !== activeSampler) {
          activeSampler.close();
          return;
        }
        for (const message of warnings) emitter.emit('error', { message });
      }).catch(() => {
        if (running && sampler === activeSampler) {
          emitter.emit('error', { message: 'Detector initialisation failed; using the centre fallback.' });
        }
      });
    },
    stop() {
      running = false;
      if (videoFrameHandle !== undefined) frameVideo.cancelVideoFrameCallback?.(videoFrameHandle);
      if (animationHandle !== undefined) cancelAnimationFrame(animationHandle);
      videoFrameHandle = undefined;
      animationHandle = undefined;
      sampler?.close();
      sampler = undefined;
      for (const track of stream?.getTracks() ?? []) track.stop();
      stream = undefined;
      video.srcObject = null;
      frames = [];
      motionSamples = [];
    },
  };
}

export type { RgbFrame };
