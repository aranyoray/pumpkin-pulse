import { describe, expect, it } from 'vitest';
import { checkWellnessCopy, WELLNESS_NOTICE } from '@seance/pulse-core';
import { ALL_UI_STRINGS, UI_STRINGS } from './copy';

describe('fortune UI copy', () => {
  it('passes the wellness checker for every string', () => {
    for (const text of ALL_UI_STRINGS) expect(checkWellnessCopy(text)).toEqual([]);
  });

  it('keeps the wellness notice visible in the string set', () => {
    expect(UI_STRINGS.wellness).toBe(WELLNESS_NOTICE);
  });
});
