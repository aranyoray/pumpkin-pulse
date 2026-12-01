import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { QualityReport } from '@seance/pulse-core';
import { createFortune, transition, type FortuneModel } from './state';

const quality = (total: number): QualityReport => ({
  total,
  components: { spectralSnr: total, motion: 1, exposure: 1, skinFraction: 1, regularity: total },
});

const ready = (): FortuneModel => ({
  ...createFortune(7),
  phase: 'reading',
  bpm: 72,
  quality: quality(0.9),
  roiPresent: true,
  lastRoiAt: 4,
  stableSince: 0,
  stableMin: 72,
  stableMax: 72,
});

describe('fortune state machine', () => {
  it('starts reading as soon as an ROI is present and reveals after stable bpm', () => {
    let model = createFortune(7);
    expect(model.phase).toBe('summoning');
    model = transition(model, { type: 'roi', present: true, t: 0 });
    expect(model.phase).toBe('reading');
    model = transition(model, { type: 'quality', quality: quality(0.9), t: 0 });
    model = transition(model, { type: 'bpm', bpm: 72, t: 0 });
    expect(model.phase).toBe('reading');
    model = transition(model, { type: 'tick', t: 1.5, dt: 1.5 });
    expect(model.phase).toBe('reading');
    model = transition(model, { type: 'bpm', bpm: 73, t: 2 });
    model = transition(model, { type: 'roi', present: true, t: 9.5 });
    model = transition(model, { type: 'tick', t: 9.6, dt: 0.1 });
    expect(model.phase).toBe('revealed');
    expect(model.revealedAt! - model.stableSince!).toBeGreaterThanOrEqual(8);
    expect(model.fortune).toBeTruthy();
  });

  it('stays in reading while bpm is null and keeps the number hidden', () => {
    const model = transition(ready(), { type: 'bpm', bpm: null, t: 4 });
    expect(model.phase).toBe('reading');
    expect(model.bpm).toBeNull();
    expect(transition(model, { type: 'tick', t: 4.1, dt: 0.1 }).phase).toBe('reading');
  });

  it('returns to summoning after three seconds without an ROI', () => {
    let model = transition(ready(), { type: 'roi', present: false, t: 4 });
    model = transition(model, { type: 'tick', t: 7.1, dt: 0.01 });
    expect(model.phase).toBe('summoning');
  });

  it('keeps fog in [0, 1] and never reveals with a null bpm', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({
          dt: fc.double({ min: 0, max: 0.5, noNaN: true }),
          bpm: fc.option(fc.integer({ min: 35, max: 200 }), { nil: null }),
          quality: fc.double({ min: 0, max: 1, noNaN: true }),
          present: fc.boolean(),
        }), { maxLength: 60 }),
        (events) => {
          let model = createFortune(3);
          let t = 0;
          for (const event of events) {
            t += event.dt;
            model = transition(model, { type: 'roi', present: event.present, t });
            model = transition(model, { type: 'quality', quality: quality(event.quality), t });
            model = transition(model, { type: 'bpm', bpm: event.bpm, t });
            model = transition(model, { type: 'tick', t, dt: event.dt });
            expect(model.fog).toBeGreaterThanOrEqual(0);
            expect(model.fog).toBeLessThanOrEqual(1);
            if (model.phase === 'revealed') {
              expect(model.bpm).not.toBeNull();
              expect(model.revealedAt! - model.stableSince!).toBeGreaterThanOrEqual(8);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('never reveals without eight stable seconds', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 40, max: 180 }), { minLength: 1, maxLength: 20 }),
        fc.double({ min: 0, max: 7.9, noNaN: true }),
        (bpms, elapsed) => {
          let model = ready();
          let t = 0;
          for (const bpm of bpms) {
            t += elapsed / bpms.length;
            model = transition(model, { type: 'bpm', bpm, t });
          }
          expect(model.phase).not.toBe('revealed');
        },
      ),
      { numRuns: 50 },
    );
  });
});
