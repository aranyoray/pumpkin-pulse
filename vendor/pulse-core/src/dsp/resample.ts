import type { RgbFrame } from '../types';
import { mean } from './math';

export interface TimedValue {
  t: number;
  value: number;
}

export interface UniformTrace {
  t: number[];
  values: number[];
}

/** Linear interpolation over real timestamps. Input is sorted in place. */
export function resample(samples: TimedValue[], fs: number): UniformTrace {
  if (samples.length === 0) return { t: [], values: [] };
  samples.sort((a, b) => a.t - b.t);
  if (samples.length === 1) return { t: [samples[0].t], values: [samples[0].value] };

  const start = samples[0].t;
  const end = samples[samples.length - 1].t;
  const count = Math.max(2, Math.floor((end - start) * fs) + 1);
  const t: number[] = [];
  const values: number[] = [];
  let index = 0;

  for (let i = 0; i < count; i += 1) {
    const time = start + i / fs;
    while (index < samples.length - 2 && samples[index + 1].t < time) index += 1;
    const left = samples[index];
    const right = samples[Math.min(index + 1, samples.length - 1)];
    const span = right.t - left.t;
    const fraction = span <= 0 ? 0 : Math.min(1, Math.max(0, (time - left.t) / span));
    t.push(time);
    values.push(left.value + (right.value - left.value) * fraction);
  }
  return { t, values };
}

export interface RgbTraces {
  t: number[];
  r: number[];
  g: number[];
  b: number[];
}

export function resampleRgb(frames: RgbFrame[], fs = 30): RgbTraces {
  const sorted = [...frames].sort((a, b) => a.t - b.t);
  const channel = (key: 'r' | 'g' | 'b') =>
    resample(sorted.map((frame) => ({ t: frame.t, value: frame[key] })), fs);
  const red = channel('r');
  return { t: red.t, r: red.values, g: channel('g').values, b: channel('b').values };
}

/** Centred moving-average subtraction with shrinking windows at the edges. */
export function detrend(values: readonly number[], fs: number): number[] {
  if (values.length === 0) return [];
  const radius = Math.max(1, Math.round(fs * 0.625));
  const prefix = [0];
  for (const value of values) prefix.push(prefix[prefix.length - 1] + value);
  return values.map((value, index) => {
    const from = Math.max(0, index - radius);
    const to = Math.min(values.length, index + radius + 1);
    return value - (prefix[to] - prefix[from]) / (to - from);
  });
}

export function center(values: readonly number[]): number[] {
  const average = mean(values);
  return values.map((value) => value - average);
}
