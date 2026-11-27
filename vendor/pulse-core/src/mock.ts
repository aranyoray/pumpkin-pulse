import { synth } from './synth';
import { createEmitter } from './events';
import type { MockEngineOptions, PulseEngine, QualityReport } from './types';

export function createMockEngine(options: MockEngineOptions = {}): PulseEngine {
  const bpm = options.bpm ?? 72;
  const quality = options.quality ?? 0.9;
  const seed = options.seed ?? 1;
  const emitter = createEmitter();
  const waveform = synth({ bpm, fs: 30, durationS: 4, noiseSnrDb: 24, seed });
  let timer: ReturnType<typeof setInterval> | undefined;
  let startedAt = 0;
  let nextBeat = 0;
  let signalAt = 0;

  const report: QualityReport = {
    total: quality,
    components: {
      spectralSnr: quality,
      motion: quality,
      exposure: quality,
      skinFraction: quality,
      regularity: quality,
    },
  };

  const tick = () => {
    const t = performance.now() / 1000 - startedAt;
    emitter.emit('quality', report);
    emitter.emit('bpm', { bpm, confidence: quality });
    emitter.emit('estimate', { bpm, confidence: quality });
    if (t >= nextBeat) {
      emitter.emit('beat', { t: startedAt + t });
      const intervals = Math.max(1, Math.floor((t - nextBeat) / (60 / bpm) + 1));
      nextBeat += intervals * (60 / bpm);
    }
    if (t >= signalAt) {
      const length = Math.min(waveform.length, 120);
      const offset = Math.floor((t * 30) % Math.max(1, waveform.length - length));
      const slice = waveform.slice(offset, offset + length);
      const raw = slice.map((frame) => frame.g - 0.4);
      const phase = t * bpm / 60;
      const filtered = raw.map((_, index) => 0.04 * Math.sin(2 * Math.PI * (bpm / 60) * (index / 30) + phase));
      emitter.emit('signal', { raw, filtered, fs: 30 });
      signalAt = t + 0.1;
    }
  };

  return {
    on: emitter.on,
    async start() {
      if (timer !== undefined) return;
      startedAt = performance.now() / 1000;
      nextBeat = 0.2;
      signalAt = 0;
      emitter.emit('quality', report);
      emitter.emit('bpm', { bpm, confidence: quality });
      emitter.emit('estimate', { bpm, confidence: quality });
      tick();
      timer = setInterval(tick, 50);
    },
    stop() {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    },
  };
}
