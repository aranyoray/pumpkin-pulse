import type { RgbFrame } from './types';
import { analyseFrames, type AnalysisOptions, type PulseAnalysis } from './dsp/pipeline';

export interface ReplayResult {
  referenceBpm: number | null;
  analysis: PulseAnalysis;
  error: number | null;
}

export function framesToCsv(frames: readonly RgbFrame[], referenceBpm: number | null): string {
  const lines = [`# referenceBpm=${referenceBpm ?? ''}`, 't,r,g,b'];
  for (const frame of frames) {
    lines.push(`${frame.t.toFixed(6)},${frame.r.toFixed(7)},${frame.g.toFixed(7)},${frame.b.toFixed(7)}`);
  }
  return `${lines.join('\n')}\n`;
}

export function parseReplayCsv(csv: string): { referenceBpm: number | null; frames: RgbFrame[] } {
  let referenceBpm: number | null = null;
  const frames: RgbFrame[] = [];
  for (const line of csv.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#')) {
      const match = /referenceBpm=([0-9.]+)/.exec(trimmed);
      if (match) referenceBpm = Number(match[1]);
      continue;
    }
    if (trimmed.startsWith('t,')) continue;
    const [t, r, g, b] = trimmed.split(',').map(Number);
    if ([t, r, g, b].every(Number.isFinite)) frames.push({ t, r, g, b });
  }
  return { referenceBpm, frames };
}

export function replayCsv(csv: string, options: AnalysisOptions = {}): ReplayResult {
  const { referenceBpm, frames } = parseReplayCsv(csv);
  const analysis = analyseFrames(frames, options);
  return {
    referenceBpm,
    analysis,
    error: referenceBpm === null || analysis.bpm === null ? null : Math.abs(referenceBpm - analysis.bpm),
  };
}
