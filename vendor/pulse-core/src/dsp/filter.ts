import { rms } from './math';

export interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

const normalise = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Biquad => ({
  b0: b0 / a0,
  b1: b1 / a0,
  b2: b2 / a0,
  a1: a1 / a0,
  a2: a2 / a0,
});

/** RBJ second-order Butterworth low-pass. */
export function lowPass(fs: number, cutoff: number): Biquad {
  const omega = (2 * Math.PI * cutoff) / fs;
  const cosine = Math.cos(omega);
  const alpha = Math.sin(omega) / Math.SQRT2;
  return normalise(
    (1 - cosine) / 2,
    1 - cosine,
    (1 - cosine) / 2,
    1 + alpha,
    -2 * cosine,
    1 - alpha,
  );
}

/** RBJ second-order Butterworth high-pass. */
export function highPass(fs: number, cutoff: number): Biquad {
  const omega = (2 * Math.PI * cutoff) / fs;
  const cosine = Math.cos(omega);
  const alpha = Math.sin(omega) / Math.SQRT2;
  return normalise(
    (1 + cosine) / 2,
    -(1 + cosine),
    (1 + cosine) / 2,
    1 + alpha,
    -2 * cosine,
    1 - alpha,
  );
}

export function applyBiquad(values: readonly number[], biquad: Biquad): number[] {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return values.map((value) => {
    const result = biquad.b0 * value + biquad.b1 * x1 + biquad.b2 * x2 - biquad.a1 * y1 - biquad.a2 * y2;
    x2 = x1;
    x1 = value;
    y2 = y1;
    y1 = result;
    return result;
  });
}

const reflectPad = (values: readonly number[], padding: number): number[] => {
  const left: number[] = [];
  const right: number[] = [];
  for (let index = padding; index > 0; index -= 1) {
    left.push(2 * values[0] - values[Math.min(index, values.length - 1)]);
    right.push(2 * values[values.length - 1] - values[Math.max(0, values.length - 1 - index)]);
  }
  return [...left, ...values, ...right];
};

/** Cascaded high-pass and low-pass, run forward and backward for zero phase. */
export function bandPass(values: readonly number[], fs: number, low = 0.7, high = 3): number[] {
  if (values.length < 4) return [...values];
  // The slightly wider high-pass compensates for the forward-backward pass's
  // passband droop while keeping the 0.7–3.0 Hz measurement band.
  const sections = [highPass(fs, low * 0.85), lowPass(fs, high)];
  const padding = Math.min(Math.max(6, Math.round(fs * 1.5)), values.length - 1);
  const padded = reflectPad(values, padding);
  let forward = padded;
  for (const section of sections) forward = applyBiquad(forward, section);
  let backward = applyBiquad([...forward].reverse(), sections[0]);
  backward = applyBiquad(backward, sections[1]).reverse();
  return backward.slice(padding, padding + values.length);
}

export function sineRms(frequency: number, fs: number, durationS: number, filtered: boolean): number {
  const length = Math.round(fs * durationS);
  const samples = Array.from({ length }, (_, index) => Math.sin((2 * Math.PI * frequency * index) / fs));
  const output = filtered ? bandPass(samples, fs) : samples;
  const from = Math.floor(length * 0.2);
  const to = Math.ceil(length * 0.8);
  return rms(output.slice(from, to));
}

export function filterGainDb(frequency: number, fs: number, durationS = 10): number {
  return 20 * Math.log10(sineRms(frequency, fs, durationS, true) / sineRms(frequency, fs, durationS, false));
}
