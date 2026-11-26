import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { synth } from '../synth';
import { analyseFrames } from './pipeline';
import { detectPeaks, isNewBeat } from './peaks';
import { filterGainDb } from './filter';
import { initialGate, updateGate } from './gate';

describe('synthetic pulse analysis', () => {
  it('reads a 72 bpm synthetic trace', () => {
    const frames = synth({ bpm: 72, fs: 30, durationS: 10, noiseSnrDb: 20, seed: 7 });
    const result = analyseFrames(frames, { method: 'pos' });
    expect(result.bpm).not.toBeNull();
    expect(Math.abs(result.bpm! - 72)).toBeLessThanOrEqual(1);
  });

  it('keeps a weak but coherent pulse above the quality gate', () => {
    const frames = synth({ bpm: 72, fs: 30, durationS: 10, amplitude: 0.5, noiseSnrDb: 10, seed: 7 });
    const result = analyseFrames(frames, { method: 'pos' });
    expect(Math.abs(result.bpm! - 72)).toBeLessThanOrEqual(2);
    expect(result.quality.total).toBeGreaterThanOrEqual(0.6);
  });

  it('tracks rates across frame rates, jitter, drift and noise', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 45, max: 180, noNaN: true }),
        fc.double({ min: 24, max: 60, noNaN: true }),
        fc.double({ min: 0, max: 8, noNaN: true }),
        fc.double({ min: 0, max: 30, noNaN: true }),
        fc.integer({ min: 1, max: 100000 }),
        (bpm, fs, jitterMs, noiseSnrDb, seed) => {
          const frames = synth({ bpm, fs, durationS: 10, jitterMs, noiseSnrDb, drift: 1, seed });
          const estimate = analyseFrames(frames, { method: 'pos' }).bpm;
          expect(estimate).not.toBeNull();
          expect(Math.abs(estimate! - bpm)).toBeLessThanOrEqual(2);
        },
      ),
      { numRuns: 30 },
    );
  });

  it('is invariant to input scale and channel offset', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 45, max: 175, noNaN: true }),
        fc.double({ min: 0.2, max: 3, noNaN: true }),
        fc.double({ min: -0.4, max: 0.4, noNaN: true }),
        fc.integer({ min: 1, max: 10000 }),
        (bpm, scale, offset, seed) => {
          const frames = synth({ bpm, fs: 30, durationS: 10, noiseSnrDb: 18, seed });
          const changed = frames.map((frame) => ({
            t: frame.t,
            r: frame.r * scale + offset,
            g: frame.g * scale + offset,
            b: frame.b * scale + offset,
          }));
          const originalEstimate = analyseFrames(frames).bpm!;
          const changedEstimate = analyseFrames(changed).bpm!;
          expect(Math.abs(originalEstimate - changedEstimate)).toBeLessThan(0.05);
        },
      ),
      { numRuns: 15 },
    );
  });

  it('counts beats within one over ten seconds', () => {
    fc.assert(
      fc.property(fc.integer({ min: 50, max: 160 }), fc.integer({ min: 1, max: 10000 }), (bpm, seed) => {
        const frames = synth({ bpm, fs: 30, durationS: 10, noiseSnrDb: 20, seed });
        const analysis = analyseFrames(frames);
        const peaks = detectPeaks(analysis.filtered, analysis.fs, bpm);
        expect(Math.abs(peaks.length - (bpm / 60) * 10)).toBeLessThanOrEqual(1);
      }),
      { numRuns: 20 },
    );
  });

  it('emits one beat per heartbeat across overlapping windows', () => {
    const frames = synth({ bpm: 72, fs: 30, durationS: 10, noiseSnrDb: 20, seed: 7 });
    let lastBeat = Number.NEGATIVE_INFINITY;
    let count = 0;
    let firstBeat = 0;
    let lastEmitted = 0;
    for (let t = 3; t <= 9.5; t += 0.1) {
      const window = frames.filter((frame) => frame.t >= t - 10 && frame.t <= t);
      const analysis = analyseFrames(window);
      for (const peak of detectPeaks(analysis.filtered, analysis.fs, 72)) {
        const beatTime = analysis.t[0] + peak / analysis.fs;
        if (beatTime <= t + 0.02 && beatTime >= t - 0.5 && isNewBeat(beatTime, lastBeat, 72)) {
          if (count === 0) firstBeat = beatTime;
          lastBeat = beatTime;
          lastEmitted = beatTime;
          count += 1;
        }
      }
    }
    const expected = ((lastEmitted - firstBeat) * 72) / 60;
    expect(Math.abs(count - 1 - expected)).toBeLessThanOrEqual(1);
  });

  it('refuses pure noise', () => {
    const frames = synth({ bpm: 72, amplitude: 0, noiseSnrDb: 0, durationS: 10, seed: 42 });
    const analysis = analyseFrames(frames);
    expect(analysis.quality.total).toBeLessThan(0.4);
    let gate = initialGate();
    for (let t = 0; t <= 5; t += 0.1) gate = updateGate(gate, analysis.quality.total, analysis.bpm, t);
    expect(gate.value).toBeNull();
  });

  it('is deterministic for a seed', () => {
    const options = { bpm: 83, fs: 27, durationS: 4, jitterMs: 5, noiseSnrDb: 8, seed: 99 };
    expect(synth(options)).toEqual(synth(options));
  });
});

describe('band-pass response', () => {
  it('passes 1.2 Hz within 1 dB', () => {
    expect(filterGainDb(1.2, 30)).toBeGreaterThan(-1);
  });

  it('attenuates 0.1 Hz and 6 Hz by at least 20 dB', () => {
    expect(filterGainDb(0.1, 30)).toBeLessThan(-20);
    expect(filterGainDb(6, 30)).toBeLessThan(-20);
  });
});

describe('refusal gate', () => {
  it('requires three good seconds and two bad seconds', () => {
    let gate = initialGate();
    gate = updateGate(gate, 0.8, 72, 0);
    gate = updateGate(gate, 0.8, 72, 2.9);
    expect(gate.value).toBeNull();
    gate = updateGate(gate, 0.8, 72, 3);
    expect(gate.value).toBe(72);
    gate = updateGate(gate, 0.2, 72, 4);
    gate = updateGate(gate, 0.2, 72, 5.9);
    expect(gate.value).toBe(72);
    gate = updateGate(gate, 0.2, 72, 6);
    expect(gate.value).toBeNull();
  });
});
