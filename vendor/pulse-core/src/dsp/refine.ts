import { clamp, mean } from './math';

/** Project the trace onto fundamental/first-harmonic quadratures at one rate. */
function projectionScore(signal: readonly number[], fs: number, bpm: number): number {
  const frequency = bpm / 60;
  const vectors: number[][] = [];
  const addBasis = (raw: number[]) => {
    let vector = raw.map((value) => value - mean(raw));
    for (const previous of vectors) {
      const projection = vector.reduce((sum, value, index) => sum + value * previous[index], 0);
      vector = vector.map((value, index) => value - projection * previous[index]);
    }
    const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
    if (norm > 1e-10) vectors.push(vector.map((value) => value / norm));
  };
  const phase = (index: number) => (2 * Math.PI * frequency * index) / fs;
  addBasis(Array.from({ length: signal.length }, (_, index) => Math.cos(phase(index))));
  addBasis(Array.from({ length: signal.length }, (_, index) => Math.sin(phase(index))));
  if (frequency * 2 <= 3) {
    addBasis(Array.from({ length: signal.length }, (_, index) => Math.cos(2 * phase(index))));
    addBasis(Array.from({ length: signal.length }, (_, index) => Math.sin(2 * phase(index))));
  }
  return vectors.reduce(
    (sum, vector) => sum + vector.reduce((inner, value, index) => inner + value * signal[index], 0) ** 2,
    0,
  );
}

/** Share of trace variance explained by a sinusoid at the supplied rate, 0..1. */
export function fitStrength(values: readonly number[], fs: number, bpm: number): number {
  if (values.length < 16 || !Number.isFinite(bpm)) return 0;
  const average = mean(values);
  const signal = values.map((value) => value - average);
  const energy = signal.reduce((sum, value) => sum + value * value, 0);
  if (energy <= 1e-20) return 0;
  return clamp(projectionScore(signal, fs, bpm) / energy);
}

/**
 * Fine-grained sinusoidal least-squares refinement around an FFT estimate.
 * Fundamental and (when in band) first-harmonic quadratures are projected
 * out together. This is substantially steadier than a single FFT bin under
 * low-SNR noise, while remaining a pure function of the supplied trace.
 */
export function refineBpm(values: readonly number[], fs: number, initialBpm: number): number {
  if (values.length < 16 || !Number.isFinite(initialBpm)) return initialBpm;
  const average = mean(values);
  const signal = values.map((value) => value - average);

  const search = (
    center: number,
    radius: number,
    step: number,
    startingBpm: number,
    startingScore: number,
  ): { bpm: number; score: number } => {
    let bestBpm = startingBpm;
    let bestScore = startingScore;
    const low = Math.max(42, center - radius);
    const high = Math.min(180, center + radius);
    for (let bpm = low; bpm <= high + 1e-9; bpm += step) {
      const score = projectionScore(signal, fs, bpm);
      if (score > bestScore) {
        bestScore = score;
        bestBpm = bpm;
      }
    }
    return { bpm: bestBpm, score: bestScore };
  };

  // Coarse-to-fine keeps the real-time path cheap without giving up the
  // 0.05 bpm resolution used by the property tests.
  const coarse = search(initialBpm, 3, 0.25, initialBpm, -1);
  return search(coarse.bpm, 0.25, 0.05, coarse.bpm, coarse.score).bpm;
}
