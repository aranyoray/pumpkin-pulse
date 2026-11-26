import { clamp, mean, std } from './math';

/** Return indices of prominent local maxima with a refractory period. */
export function detectPeaks(signal: readonly number[], fs: number, bpm: number | null): number[] {
  if (signal.length < 3) return [];
  const average = mean(signal);
  const deviation = std(signal);
  if (deviation < 1e-10) return [];
  const threshold = average + deviation * 0.35;
  const safeBpm = bpm === null ? 75 : clamp(bpm, 40, 190);
  const refractory = Math.max(2, Math.round(fs * (60 / safeBpm) * 0.6));
  const peaks: number[] = [];

  for (let index = 1; index < signal.length - 1; index += 1) {
    if (signal[index] < threshold || signal[index] < signal[index - 1] || signal[index] < signal[index + 1]) {
      continue;
    }
    const previous = peaks[peaks.length - 1];
    if (previous !== undefined && index - previous < refractory) {
      if (signal[index] > signal[previous]) peaks[peaks.length - 1] = index;
      continue;
    }
    peaks.push(index);
  }
  return peaks;
}

export function instantaneousBpm(beatTimes: readonly number[]): number | null {
  if (beatTimes.length < 2) return null;
  const interval = beatTimes[beatTimes.length - 1] - beatTimes[beatTimes.length - 2];
  return interval > 0 ? 60 / interval : null;
}

/** Cross-window emission guard: at most one beat per refractory interval. */
export function isNewBeat(beatTime: number, lastBeat: number, bpm: number | null): boolean {
  if (beatTime <= lastBeat) return false;
  const safeBpm = bpm === null ? 75 : clamp(bpm, 40, 190);
  return beatTime - lastBeat >= 0.6 * (60 / safeBpm);
}
