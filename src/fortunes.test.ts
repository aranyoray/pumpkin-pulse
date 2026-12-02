import { describe, expect, it } from 'vitest';
import { checkWellnessCopy } from '@seance/pulse-core';
import { ALL_FORTUNES, FORTUNES, fortuneBand, fortuneFor } from './fortunes';

describe('fortunes', () => {
  it('has at least thirty lines and every line passes the wellness checker', () => {
    expect(ALL_FORTUNES.length).toBeGreaterThanOrEqual(30);
    for (const line of ALL_FORTUNES) expect(checkWellnessCopy(line)).toEqual([]);
  });

  it('is deterministic for a seed and band', () => {
    const line = fortuneFor(72, 42);
    expect(line).toBe(fortuneFor(72, 42));
    expect(FORTUNES[fortuneBand(72)]).toContain(line);
  });

  it('maps every bpm from 30 to 220 to a line', () => {
    for (let bpm = 30; bpm <= 220; bpm += 1) {
      expect(ALL_FORTUNES).toContain(fortuneFor(bpm, 5));
    }
  });

  it('covers all five bands', () => {
    expect(new Set([30, 65, 80, 100, 130].map(fortuneBand))).toEqual(
      new Set(['low', 'steady', 'brisk', 'quick', 'fierce']),
    );
  });
});
