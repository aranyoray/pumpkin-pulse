import type { PulseMethod, QualityReport, RgbFrame } from '../types';
import { bandPass } from './filter';
import { detrend, resampleRgb } from './resample';
import { extractPulse, posAffine } from './extract';
import { spectralEstimate, type SpectralEstimate } from './spectral';
import { refineBpm, fitStrength } from './refine';
import { qualityFromWindow } from './quality';

export interface AnalysisOptions {
  method?: PulseMethod;
  fs?: number;
  qualityContext?: {
    motion?: number;
    exposure?: number;
    skinFraction?: number;
  };
}

export interface PulseAnalysis {
  t: number[];
  raw: number[];
  filtered: number[];
  fs: number;
  bpm: number | null;
  spectral: SpectralEstimate;
  quality: QualityReport;
}

const emptySpectral: SpectralEstimate = {
  bpm: null,
  peakHz: null,
  powerRatio: 0,
  peakPower: 0,
  bandPower: 0,
  peakiness: 0,
  fit: 0,
};

export function analyseFrames(frames: readonly RgbFrame[], options: AnalysisOptions = {}): PulseAnalysis {
  const fs = options.fs ?? 30;
  const method = options.method ?? 'pos';
  const sorted = [...frames].sort((a, b) => a.t - b.t);
  if (sorted.length < 8 || sorted[sorted.length - 1].t - sorted[0].t < 1) {
    const traces = resampleRgb(sorted, fs);
    const raw = traces.g;
    return {
      t: traces.t,
      raw,
      filtered: raw.map(() => 0),
      fs,
      bpm: null,
      spectral: emptySpectral,
      quality: { total: 0, components: { spectralSnr: 0, motion: 0, exposure: 0, skinFraction: 0, regularity: 0 } },
    };
  }

  const traces = resampleRgb(sorted, fs);
  const raw = extractPulse(traces, method);
  const filtered = bandPass(detrend(raw, fs), fs);
  const standardSpectral = spectralEstimate(filtered, fs);

  // The standard POS trace drives visualisation, quality and beat detection.
  // The green spectrum is an affine-invariant rate anchor: unlike a colour
  // projection, it cannot flip to a different colour-noise peak. POS remains
  // the default pulse trace and a fallback if green has no usable spectrum.
  let rateSpectral = standardSpectral;
  let rateTrace = filtered;
  if (method === 'pos') {
    const greenFiltered = bandPass(detrend(traces.g, fs), fs);
    const greenSpectral = spectralEstimate(greenFiltered, fs);
    if (greenSpectral.bpm !== null) {
      rateSpectral = greenSpectral;
      rateTrace = greenFiltered;
    } else {
      const invariantRaw = posAffine(traces);
      const invariantFiltered = bandPass(detrend(invariantRaw, fs), fs);
      rateSpectral = spectralEstimate(invariantFiltered, fs);
      rateTrace = invariantFiltered;
    }
  }
  const initialBpm = rateSpectral.bpm ?? standardSpectral.bpm;
  const bpm = initialBpm === null ? null : refineBpm(rateTrace, fs, initialBpm);
  const spectral: SpectralEstimate = {
    ...rateSpectral,
    bpm,
    peakHz: bpm === null ? rateSpectral.peakHz : bpm / 60,
    fit: bpm === null ? 0 : fitStrength(rateTrace, fs, bpm),
  };
  const quality = qualityFromWindow({
    filtered: rateTrace,
    fs,
    spectralRatio: spectral.powerRatio,
    spectralPeakiness: spectral.peakiness,
    spectralFit: spectral.fit,
    motion: options.qualityContext?.motion ?? 0,
    exposure: options.qualityContext?.exposure ?? 0.5,
    skinFraction: options.qualityContext?.skinFraction ?? 1,
    bpm,
  });
  return { t: traces.t, raw, filtered, fs, bpm, spectral, quality };
}
