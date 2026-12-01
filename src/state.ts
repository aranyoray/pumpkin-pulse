import type { QualityReport } from '@seance/pulse-core';
import { fortuneFor } from './fortunes';

export type FortunePhase = 'summoning' | 'clouded' | 'clearing' | 'reading' | 'revealed';

export interface FortuneModel {
  phase: FortunePhase;
  bpm: number | null;
  quality: QualityReport;
  fog: number;
  seed: number;
  roiPresent: boolean;
  lastRoiAt: number;
  clearingStartedAt: number | null;
  stableSince: number | null;
  stableMin: number | null;
  stableMax: number | null;
  revealedAt: number | null;
  fortune: string | null;
}

export type FortuneAction =
  | { type: 'roi'; present: boolean; t: number }
  | { type: 'quality'; quality: QualityReport; t: number }
  | { type: 'bpm'; bpm: number | null; t: number }
  | { type: 'tick'; t: number; dt: number }
  | { type: 'reset'; t: number };

const emptyQuality = (): QualityReport => ({
  total: 0,
  components: { spectralSnr: 0, motion: 0, exposure: 0, skinFraction: 0, regularity: 0 },
});

export const createFortune = (seed = 2026): FortuneModel => ({
  phase: 'summoning',
  bpm: null,
  quality: emptyQuality(),
  fog: 1,
  seed,
  roiPresent: false,
  lastRoiAt: Number.NEGATIVE_INFINITY,
  clearingStartedAt: null,
  stableSince: null,
  stableMin: null,
  stableMax: null,
  revealedAt: null,
  fortune: null,
});

const resetStability = (model: FortuneModel): FortuneModel => ({
  ...model,
  stableSince: null,
  stableMin: null,
  stableMax: null,
});

const beginClearing = (model: FortuneModel, t: number): FortuneModel => ({
  ...resetStability(model),
  phase: 'clearing',
  clearingStartedAt: t,
});

const beginReading = (model: FortuneModel, t: number): FortuneModel => ({
  ...model,
  phase: 'reading',
  clearingStartedAt: null,
  stableSince: t,
  stableMin: model.bpm,
  stableMax: model.bpm,
  revealedAt: null,
  fortune: null,
});

const updateStableReading = (model: FortuneModel, t: number): FortuneModel => {
  if (model.phase !== 'reading' || model.bpm === null) return model;
  if (model.stableSince === null || model.stableMin === null || model.stableMax === null) {
    return beginReading(model, t);
  }
  const stableMin = Math.min(model.stableMin, model.bpm);
  const stableMax = Math.max(model.stableMax, model.bpm);
  if (stableMax - stableMin > 6) {
    return { ...model, stableSince: t, stableMin: model.bpm, stableMax: model.bpm };
  }
  if (t - model.stableSince >= 8) {
    return {
      ...model,
      phase: 'revealed',
      stableMin,
      stableMax,
      revealedAt: t,
      fortune: fortuneFor(model.bpm, model.seed),
    };
  }
  return { ...model, stableMin, stableMax };
};

const fogTarget = (model: FortuneModel, t: number): number => {
  if (model.phase === 'summoning') return 0.96;
  if (model.phase === 'clouded') return 1 - model.quality.total;
  if (model.phase === 'clearing') {
    const progress = model.clearingStartedAt === null ? 1 : Math.min(1, (t - model.clearingStartedAt) / 1.5);
    return (1 - model.quality.total) * (1 - progress);
  }
  if (model.phase === 'reading' && model.bpm === null) return 1 - model.quality.total;
  if (model.phase === 'reading' || model.phase === 'revealed') return 0;
  return 0;
};

const advanceTime = (model: FortuneModel, t: number, dt: number): FortuneModel => {
  let next = model;
  if (!next.roiPresent || t - next.lastRoiAt > 3) {
    if (next.phase !== 'summoning') {
      next = { ...createFortune(next.seed), quality: next.quality, fog: next.fog };
    }
  } else {
    if (next.phase === 'clearing' && next.clearingStartedAt !== null && t - next.clearingStartedAt >= 1.5) {
      next = beginReading(next, t);
    }
    next = updateStableReading(next, t);
  }
  const target = fogTarget(next, t);
  const fog = Math.min(1, Math.max(0, next.fog + (target - next.fog) * Math.min(1, Math.max(0, dt) * 5)));
  return { ...next, fog };
};

export function transition(model: FortuneModel, action: FortuneAction): FortuneModel {
  if (action.type === 'reset') return createFortune(model.seed);
  if (action.type === 'tick') return advanceTime(model, action.t, action.dt);
  if (action.type === 'quality') return { ...model, quality: action.quality };
  if (action.type === 'roi') {
    const withRoi = {
      ...model,
      roiPresent: action.present,
      lastRoiAt: action.present ? action.t : model.lastRoiAt,
    };
    if (action.present && withRoi.phase === 'summoning') return beginReading(withRoi, action.t);
    return withRoi;
  }

  const withBpm = { ...model, bpm: action.bpm };
  if (action.bpm === null) {
    if (withBpm.roiPresent && withBpm.phase !== 'summoning') {
      // Stay in reading with the approximate/quality state; the number is
      // hidden until an estimate or gated bpm is available.
      if (withBpm.phase === 'reading') return withBpm;
      return { ...resetStability(withBpm), phase: 'clouded', clearingStartedAt: null, revealedAt: null, fortune: null };
    }
    return withBpm;
  }
  if (!withBpm.roiPresent) return withBpm;
  if (withBpm.phase === 'summoning') return beginClearing({ ...withBpm, phase: 'clouded' }, action.t);
  if (withBpm.phase === 'clouded') return beginClearing(withBpm, action.t);
  if (withBpm.phase === 'clearing') {
    if (withBpm.clearingStartedAt !== null && action.t - withBpm.clearingStartedAt >= 1.5) {
      return updateStableReading(beginReading(withBpm, action.t), action.t);
    }
    return withBpm;
  }
  return updateStableReading(withBpm, action.t);
}

export const fogTargetFor = (model: FortuneModel, t: number): number => fogTarget(model, t);
