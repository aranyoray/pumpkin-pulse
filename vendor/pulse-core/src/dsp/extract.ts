import type { PulseMethod } from '../types';
import { mean, std } from './math';
import type { RgbTraces } from './resample';

const meanNormalise = (values: readonly number[]): number[] => {
  const average = mean(values);
  return values.map((value) => value / (Math.abs(average) < 1e-9 ? 1 : average));
};

const project = (r: number[], g: number[], b: number[]): number[] => {
  const s1 = g.map((value, index) => value - b[index]);
  const s2 = g.map((value, index) => value + b[index] - 2 * r[index]);
  const denominator = std(s2);
  const alpha = Math.abs(denominator) < 1e-9 ? 0 : std(s1) / denominator;
  return s1.map((value, index) => value + alpha * s2[index]);
};

/** Plane-Orthogonal-to-Skin projection over the supplied RGB window. */
export function pos(traces: RgbTraces): number[] {
  return project(meanNormalise(traces.r), meanNormalise(traces.g), meanNormalise(traces.b));
}

/**
 * Affine-invariant POS used as a rate cross-check. A shared scale preserves the
 * relative colour amplitudes, unlike independently normalising each channel.
 */
export function posAffine(traces: RgbTraces): number[] {
  const channels = [traces.r, traces.g, traces.b].map((values) => {
    const average = mean(values);
    return values.map((value) => value - average);
  });
  const scale = Math.sqrt(
    (std(channels[0]) ** 2 + std(channels[1]) ** 2 + std(channels[2]) ** 2) / 3,
  ) || 1;
  const [r, g, b] = channels.map((values) => values.map((value) => value / scale));
  return project(r, g, b);
}

export function extractPulse(traces: RgbTraces, method: PulseMethod): number[] {
  return method === 'green' ? [...traces.g] : pos(traces);
}
