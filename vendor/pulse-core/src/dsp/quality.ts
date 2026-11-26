import type { QualityComponents, QualityReport } from '../types';
import { clamp, mean, median, std } from './math';
import { detectPeaks } from './peaks';

export interface QualityInput {
  filtered: readonly number[];
  fs: number;
  spectralRatio: number;
  /** Peak bin power / mean in-band bin power. */
  spectralPeakiness?: number;
  /** Sinusoidal fit share, 0..1. */
  spectralFit?: number;
  /** Mean recent centroid displacement as a fraction of frame width, 0..1. */
  motion: number;
  /** Mean luma, 0..1. */
  exposure: number;
  skinFraction: number;
  bpm: number | null;
}

export function qualityFromWindow(input: QualityInput): QualityReport {
  const ratioScore = clamp((input.spectralRatio - 0.3) / 0.45);
  const peakScore = clamp(((input.spectralPeakiness ?? 0) - 5) / 3);
  const fitScore = clamp(((input.spectralFit ?? 0) - 0.15) / 0.35);
  const spectralSnr = clamp(0.6 * fitScore + 0.2 * ratioScore + 0.2 * peakScore);
  const motion = 1 - clamp(input.motion);
  const exposure = clamp(Math.min(input.exposure / 0.25, (1 - input.exposure) / 0.15));
  const skinFraction = clamp((input.skinFraction - 0.08) / 0.5);
  const peaks = input.bpm === null ? [] : detectPeaks(input.filtered, input.fs, input.bpm);
  const intervals = peaks.slice(1).map((peak, index) => (peak - peaks[index]) / input.fs);
  const intervalMean = mean(intervals);
  const regularity = intervals.length < 2 || intervalMean <= 0
    ? 0
    : clamp(1 - std(intervals) / intervalMean / 0.35);
  const components: QualityComponents = { spectralSnr, motion, exposure, skinFraction, regularity };
  const total = clamp(
    0.6 * spectralSnr + 0.2 * regularity + 0.07 * motion + 0.03 * exposure + 0.1 * skinFraction,
  );
  return { total, components };
}

export const medianOrZero = (values: readonly number[]): number => (values.length ? median(values) : 0);
