import { describe, expect, it } from 'vitest';
import { BANNED_WELLNESS_TERMS, checkWellnessCopy, WELLNESS_NOTICE } from './wellness';

describe('wellness copy', () => {
  it('finds every banned whole word case-insensitively', () => {
    expect(checkWellnessCopy('Your heart rate is normal, not AFib.')).toEqual(['normal', 'afib']);
    expect(checkWellnessCopy('A diagnosis of arrhythmia from a doctor.')).toEqual([
      'diagnosis',
      'doctor',
      'arrhythmia',
    ]);
  });

  it('does not flag longer words that merely contain a term', () => {
    expect(checkWellnessCopy('Normalisation is a technical process.')).toEqual([]);
  });

  it('keeps the notice itself within the copy rules', () => {
    expect(checkWellnessCopy(WELLNESS_NOTICE)).toEqual([]);
    expect(WELLNESS_NOTICE.toLowerCase()).toContain('wellness');
    expect(BANNED_WELLNESS_TERMS).toHaveLength(13);
  });
});
