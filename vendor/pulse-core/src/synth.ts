import type { RgbFrame } from './types';
import { mulberry32 } from './dsp/math';

export interface SynthOptions {
  bpm: number;
  fs?: number;
  durationS?: number;
  jitterMs?: number;
  amplitude?: number;
  drift?: number;
  noiseSnrDb?: number;
  motionSpikes?: boolean;
  seed?: number;
}

/**
 * Seeded skin-like RGB trace: a mostly-green pulse vector, shared illumination
 * drift and independent sensor noise. Times are in seconds.
 */
export function synth(options: SynthOptions): RgbFrame[] {
  const {
    bpm,
    fs = 30,
    durationS = 10,
    jitterMs = 0,
    amplitude = 1,
    drift = 1,
    noiseSnrDb = 20,
    motionSpikes = false,
    seed = 1,
  } = options;
  const random = mulberry32(seed);
  const gaussian = () => {
    const u = Math.max(1e-12, random());
    const v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const count = Math.max(2, Math.round(fs * durationS));
  const noise = 0.04 * 10 ** (-noiseSnrDb / 20);
  const frames: RgbFrame[] = [];

  for (let index = 0; index < count; index += 1) {
    const jitter = jitterMs === 0 ? 0 : ((random() * 2 - 1) * jitterMs) / 1000;
    const t = index / fs + jitter;
    const phase = (2 * Math.PI * bpm * index) / (60 * fs);
    const pulse = amplitude * 0.04 * (Math.sin(phase) + 0.18 * Math.sin(2 * phase + 0.4));
    const illumination =
      0.015 * drift * Math.sin(2 * Math.PI * 0.11 * index / fs) +
      0.008 * drift * Math.sin(2 * Math.PI * 0.037 * index / fs + 0.5);
    const spike = motionSpikes && random() < 0.008 ? 0.08 * (random() - 0.5) : 0;
    frames.push({
      t,
      r: 0.65 + illumination + spike + 0.3 * pulse + noise * gaussian(),
      g: 0.4 + illumination + spike + pulse + noise * gaussian(),
      b: 0.3 + illumination + spike + 0.25 * pulse + noise * gaussian(),
    });
  }
  return frames.sort((a, b) => a.t - b.t);
}
