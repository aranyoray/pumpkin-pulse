# @seance/pulse-core

On-device remote-photoplethysmography for the browser. The engine samples an ordinary webcam, extracts a pulse trace, and refuses to report a rate until the signal is clean enough. There is no backend, storage, analytics, or frame upload.

## Quick start

```ts
import {
  createPulseEngine,
  createMockEngine,
  WELLNESS_NOTICE,
  checkWellnessCopy,
} from '@seance/pulse-core';

const mock = new URLSearchParams(location.search).get('mock') === '1';
const engine = mock
  ? createMockEngine({ bpm: 72, quality: 0.9, seed: 1 })
  : createPulseEngine({ video, roi: 'auto', method: 'pos' });

engine.on('beat', ({ t }) => console.log('beat at', t));
engine.on('bpm', ({ bpm, confidence }) => {
  // bpm is number | null. Never render a number when it is null.
});
engine.on('quality', (quality) => console.log(quality.total, quality.components));
engine.on('signal', ({ raw, filtered, fs }) => drawTrace(raw, filtered, fs));

await engine.start(); // call from a user gesture so the browser grants camera access
// later:
engine.stop();
```

When `mock` is active, the app must show a large `SIMULATED` watermark. Mock mode is only for `?mock=1`. Display `WELLNESS_NOTICE` on every screen.

## Engine API

### `createPulseEngine(options): PulseEngine`

```ts
type PulseEngineOptions = {
  video: HTMLVideoElement; // muted, playsinline; the engine owns the camera stream
  roi?: 'palm' | 'face' | 'auto'; // default 'auto'
  method?: 'green' | 'pos'; // default 'pos'
};
```

`roi: 'palm'` uses MediaPipe Hands landmarks 0, 1, 5, 9, 13, 17 with a 15% inset. `'face'` uses forehead and cheeks. `'auto'` prefers palm and falls back to face. A centre box is used when detection is unavailable and is marked as fallback. MediaPipe Tasks Vision and its models are lazy-loaded from CDN; frames stay in the browser.

Each app must serve `public/mediapipe-loader.js` (included in both apps). The loader is a native browser module, which keeps Next.js/Turbopack from rewriting the CDN import. Copy it into a new app's `public/` directory.

### `createMockEngine(options): PulseEngine`

```ts
const engine = createMockEngine({ bpm: 72, quality: 0.9, seed: 1 });
```

Deterministic, camera-free implementation of the same event API. `bpm` defaults to 72, `quality` to 0.9 and `seed` to 1.

### `PulseEngine`

```ts
interface PulseEngine {
  on<K extends keyof PulseEvents>(event: K, listener: (value: PulseEvents[K]) => void): () => void;
  start(): Promise<void>;
  stop(): void;
}
```

`on` returns an unsubscribe function. `start` requests the camera and resolves once the preview is running; MediaPipe detectors load lazily in the background. It rejects if camera access fails. `stop` stops the camera tracks and all timers.

Events:

| Event | Payload | Meaning |
|---|---|---|
| `beat` | `{ t: number }` | One detected pulse, timestamp in seconds |
| `bpm` | `{ bpm: number \| null, confidence: number }` | Gated rate; `null` means the signal is not clean enough to trust |
| `estimate` | `{ bpm: number \| null, confidence: number }` | Early ungated estimate for an approximate on-screen reading; show with an `≈` marker |
| `quality` | `QualityReport` | Total and component scores in [0, 1] |
| `signal` | `{ raw: number[]; filtered: number[]; fs: number }` | Current 10-second display traces, normally 30 Hz |
| `frame` | `SampledFrame` | Raw ROI sample for debug recording and the visible palm/face overlay (`roi` contains normalised polygons) |
| `error` | `{ message: string }` | Camera/detector problem; a fallback may still run |

```ts
type QualityReport = {
  total: number;
  components: {
    spectralSnr: number;
    motion: number;
    exposure: number;
    skinFraction: number;
    regularity: number;
  };
};
```

The gate requires quality ≥ 0.6 for 3 seconds before reporting a number, and returns to `null` after quality < 0.4 for 2 seconds.

## Wellness utilities

```ts
import { WELLNESS_NOTICE, checkWellnessCopy, BANNED_WELLNESS_TERMS } from '@seance/pulse-core';

WELLNESS_NOTICE; // "Wellness only. Not a medical device."
checkWellnessCopy('Your heart rate is normal'); // ['normal']
checkWellnessCopy('The spirits are stirred'); // []
BANNED_WELLNESS_TERMS; // readonly list used by the checker
```

Run `checkWellnessCopy` over every user-visible app string in a test.

## Synthetic signals and replay

```ts
import { synth, framesToCsv, parseReplayCsv, replayCsv } from '@seance/pulse-core';

const frames = synth({
  bpm: 72,
  fs: 30,
  durationS: 10,
  jitterMs: 4,
  amplitude: 1,
  drift: 1,
  noiseSnrDb: 12,
  motionSpikes: false,
  seed: 1,
}); // RgbFrame[] with t, r, g, b

const csv = framesToCsv(frames, 72);
const { referenceBpm, frames: replayed } = parseReplayCsv(csv);
const result = replayCsv(csv, { method: 'pos' });
// result.analysis.bpm, result.analysis.quality, result.error
```

The debug page (`pnpm --filter @seance/pulse-core dev`, then `/debug.html`) records these CSVs from the live camera. A reference rate can be typed before download. `fixtures/synthetic-72.csv` is replayed in `replay.test.ts`.

## Pure DSP API

All functions below are exported from the package root and are DOM-free.

```ts
import {
  analyseFrames, resample, resampleRgb, detrend, bandPass,
  extractPulse, pos, spectralEstimate, refineBpm, detectPeaks,
  qualityFromWindow, updateGate, initialGate,
} from '@seance/pulse-core';

const analysis = analyseFrames(frames, {
  method: 'pos',
  fs: 30,
  qualityContext: { motion: 0.1, exposure: 0.5, skinFraction: 0.8 },
});
// { t, raw, filtered, fs, bpm, spectral, quality }
```

- `analyseFrames(frames, options)` — full RGB-frame-to-rate pipeline; returns `PulseAnalysis`.
- `resample(samples, fs)` — linear interpolation of `{t, value}` samples onto a uniform grid.
- `resampleRgb(frames, fs)` — returns `{t, r, g, b}` arrays.
- `detrend(values, fs)` — centred moving-average subtraction.
- `bandPass(values, fs, low?, high?)` — zero-phase Butterworth band-pass.
- `lowPass(fs, cutoff)`, `highPass(fs, cutoff)` — RBJ biquad coefficients.
- `applyBiquad(values, biquad)` — one filter section.
- `filterGainDb(frequency, fs, durationS?)` — measured sine response in dB.
- `extractPulse(traces, 'green' | 'pos')` — channel extraction; `pos(traces)` is also exported.
- `fft(real, imaginary?)`, `spectrum(values, fs)` — radix-2 FFT and one-sided power spectrum.
- `spectralEstimate(values, fs, low?, high?)` — interpolated in-band peak, harmonic-aware ratio and band power.
- `refineBpm(values, fs, initialBpm)` — local sinusoidal least-squares refinement.
- `detectPeaks(signal, fs, bpm)` — refractory local-maximum indices.
- `instantaneousBpm(beatTimes)` — 60 / latest inter-beat interval.
- `qualityFromWindow(input)` — total and components; takes `filtered`, `fs`, `spectralRatio`, optional `spectralPeakiness`, optional `spectralFit`, `motion`, `exposure`, `skinFraction`, `bpm`.
- `fitStrength(values, fs, bpm)` — share of trace variance explained by the estimated sinusoid; used to keep the gate reliable in low light.
- `initialGate()`, `updateGate(state, quality, bpm, t)` — pure refusal-gate state machine.
- `medianSmooth(history, value, size?)` — median of recent estimates.
- `mean`, `median`, `std`, `rms`, `clamp`, `nextPowerOfTwo`, `mulberry32`, `center`, `spectralFlatness` — numerical helpers.

Types exported: `RgbFrame`, `RoiPoint`, `SampledFrame`, `PulseEngine`, `PulseEngineOptions`, `PulseEvents`, `PulseSignal`, `PulseMethod`, `RoiMode`, `QualityReport`, `QualityComponents`, `MockEngineOptions`, `SynthOptions`, `AnalysisOptions`, `PulseAnalysis`, `SpectralEstimate`, `Spectrum`, `RgbTraces`, `TimedValue`, `UniformTrace`, `Biquad`, `QualityInput`, `GateState`, `ReplayResult`.

## Development

```sh
pnpm --filter @seance/pulse-core test
pnpm --filter @seance/pulse-core build
pnpm --filter @seance/pulse-core dev
```

Open `/debug.html` for the live palm trace and CSV recorder. Use localhost or HTTPS for camera access.
