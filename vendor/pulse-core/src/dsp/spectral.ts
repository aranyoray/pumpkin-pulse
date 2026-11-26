import { clamp, mean, nextPowerOfTwo } from './math';

export interface Spectrum {
  frequencies: number[];
  power: number[];
}

export interface SpectralEstimate {
  bpm: number | null;
  peakHz: number | null;
  powerRatio: number;
  peakPower: number;
  bandPower: number;
  /** Peak bin power relative to the mean in-band bin. */
  peakiness: number;
  /** Share of trace variance explained by the estimated sinusoid, 0..1. */
  fit: number;
}

export function fft(realInput: readonly number[], imaginaryInput?: readonly number[]): { re: number[]; im: number[] } {
  const size = realInput.length;
  const re = [...realInput];
  const im = imaginaryInput ? [...imaginaryInput] : Array<number>(size).fill(0);

  for (let index = 1, reversed = 0; index < size; index += 1) {
    let bit = size >> 1;
    for (; reversed & bit; bit >>= 1) reversed ^= bit;
    reversed ^= bit;
    if (index < reversed) {
      [re[index], re[reversed]] = [re[reversed], re[index]];
      [im[index], im[reversed]] = [im[reversed], im[index]];
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const stepRe = Math.cos(angle);
    const stepIm = Math.sin(angle);
    for (let start = 0; start < size; start += length) {
      let factorRe = 1;
      let factorIm = 0;
      for (let offset = 0; offset < length / 2; offset += 1) {
        const even = start + offset;
        const odd = even + length / 2;
        const oddRe = re[odd] * factorRe - im[odd] * factorIm;
        const oddIm = re[odd] * factorIm + im[odd] * factorRe;
        re[odd] = re[even] - oddRe;
        im[odd] = im[even] - oddIm;
        re[even] += oddRe;
        im[even] += oddIm;
        const nextRe = factorRe * stepRe - factorIm * stepIm;
        factorIm = factorRe * stepIm + factorIm * stepRe;
        factorRe = nextRe;
      }
    }
  }
  return { re, im };
}

export function spectrum(values: readonly number[], fs: number): Spectrum {
  const size = nextPowerOfTwo(values.length * 4);
  const windowed = values.map((value, index) =>
    value * (0.5 - 0.5 * Math.cos((2 * Math.PI * index) / Math.max(1, values.length - 1))),
  );
  const { re, im } = fft([...windowed, ...Array<number>(size - values.length).fill(0)]);
  const frequencies: number[] = [];
  const power: number[] = [];
  for (let index = 0; index <= size / 2; index += 1) {
    frequencies.push((index * fs) / size);
    power.push(re[index] ** 2 + im[index] ** 2);
  }
  return { frequencies, power };
}

export function spectralEstimate(values: readonly number[], fs: number, low = 0.7, high = 3): SpectralEstimate {
  if (values.length < 8 || values.every((value) => Math.abs(value) < 1e-12)) {
    return { bpm: null, peakHz: null, powerRatio: 0, peakPower: 0, bandPower: 0, peakiness: 0, fit: 0 };
  }
  const { frequencies, power } = spectrum(values, fs);
  const upper = Math.min(high, fs / 2 - 1e-6);
  const indices = frequencies
    .map((frequency, index) => ({ frequency, index }))
    .filter(({ frequency }) => frequency >= low && frequency <= upper)
    .map(({ index }) => index);
  if (indices.length === 0) return { bpm: null, peakHz: null, powerRatio: 0, peakPower: 0, bandPower: 0, peakiness: 0, fit: 0 };

  const binHz = fs / ((power.length - 1) * 2);
  let peak = indices[0];
  for (const index of indices) if (power[index] > power[peak]) peak = index;

  const left = Math.log(power[Math.max(0, peak - 1)] + 1e-20);
  const centre = Math.log(power[peak] + 1e-20);
  const right = Math.log(power[Math.min(power.length - 1, peak + 1)] + 1e-20);
  const denominator = left - 2 * centre + right;
  const offset = Math.abs(denominator) < 1e-12 ? 0 : clamp((0.5 * (left - right)) / denominator, -0.5, 0.5);
  const peakHz = (peak + offset) * binHz;

  let signalPower = 0;
  let bandPower = 0;
  for (const index of indices) {
    const frequency = frequencies[index];
    bandPower += power[index];
    if (Math.abs(frequency - peakHz) <= 0.1 || Math.abs(frequency - peakHz * 2) <= 0.1) {
      signalPower += power[index];
    }
  }
  return {
    bpm: peakHz * 60,
    peakHz,
    powerRatio: bandPower <= 0 ? 0 : signalPower / bandPower,
    peakPower: power[peak],
    bandPower,
    peakiness: bandPower <= 0 ? 0 : power[peak] / (bandPower / indices.length),
    fit: 0,
  };
}

export function medianSmooth(history: number[], value: number, size = 5): number {
  const next = [...history, value].slice(-size);
  const sorted = [...next].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export const spectralFlatness = (values: readonly number[]): number => {
  const positive = values.filter((value) => value > 0);
  if (positive.length === 0) return 1;
  const geometric = Math.exp(mean(positive.map((value) => Math.log(value))));
  return geometric / mean(positive);
};
