export type RoiMode = 'palm' | 'face' | 'auto';
export type PulseMethod = 'green' | 'pos';

export interface RgbFrame {
  /** Seconds on a monotonic clock. */
  t: number;
  r: number;
  g: number;
  b: number;
}

export interface RoiPoint {
  x: number;
  y: number;
}

export interface SampledFrame extends RgbFrame {
  brightness: number;
  skinFraction: number;
  cx: number;
  cy: number;
  fallback: boolean;
  /** Normalised ROI polygons for the visible palm/face capture overlay. */
  roi?: RoiPoint[][];
}

export interface QualityComponents {
  spectralSnr: number;
  motion: number;
  exposure: number;
  skinFraction: number;
  regularity: number;
}

export interface QualityReport {
  total: number;
  components: QualityComponents;
}

export interface PulseSignal {
  raw: number[];
  filtered: number[];
  fs: number;
}

export interface PulseEvents {
  beat: { t: number };
  /** Gated reading: null means the signal is not clean enough to trust. */
  bpm: { bpm: number | null; confidence: number };
  /** Early, ungated estimate for an approximate on-screen reading. */
  estimate: { bpm: number | null; confidence: number };
  quality: QualityReport;
  signal: PulseSignal;
  frame: SampledFrame;
  error: { message: string };
}

export interface PulseEngine {
  on<K extends keyof PulseEvents>(event: K, listener: (value: PulseEvents[K]) => void): () => void;
  start(): Promise<void>;
  stop(): void;
}

export interface PulseEngineOptions {
  video: HTMLVideoElement;
  roi?: RoiMode;
  method?: PulseMethod;
}

export interface MockEngineOptions {
  bpm?: number;
  quality?: number;
  seed?: number;
}
