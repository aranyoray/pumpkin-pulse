import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/synthetic-72.csv?raw';
import { framesToCsv, parseReplayCsv, replayCsv } from './replay';
import { synth } from './synth';

describe('CSV replay', () => {
  it('round-trips frames and the reference rate', () => {
    const frames = synth({ bpm: 80, durationS: 2, seed: 4 });
    const parsed = parseReplayCsv(framesToCsv(frames, 80));
    expect(parsed.referenceBpm).toBe(80);
    expect(parsed.frames).toHaveLength(frames.length);
    expect(parsed.frames[0].t).toBeCloseTo(frames[0].t, 5);
  });

  it('replays the recorded fixture within 5 bpm', () => {
    const result = replayCsv(fixture);
    expect(result.referenceBpm).toBe(72);
    expect(result.analysis.bpm).not.toBeNull();
    expect(result.error).not.toBeNull();
    expect(result.error!).toBeLessThanOrEqual(5);
  });
});
