# pulse-core design

## Architecture
`src/index.ts` is the only app-facing entry point. Pure numerical code lives in `src/dsp/`; browser camera/ROI code lives in `src/engine.ts`; the mock and wellness utilities are independent modules. Apps never import internals.

Samples use seconds. `prepareWindow` sorts and linearly resamples RGB channels onto a 30 Hz grid. Green extraction uses the green channel. POS normalises RGB by its temporal mean, forms `S1 = G-B`, `S2 = G+B-2R`, and combines them using `std(S1)/std(S2)`. A moving-average detrend (1.25 s) precedes a second-order Butterworth high-pass at 0.7 Hz and low-pass at 3.0 Hz, implemented as RBJ biquads and applied forward-backward with reflected padding. The simplest moving-average detrend is chosen over smoothness priors to keep the pure code small; the subsequent zero-phase filter supplies the specified band limit.

A 4× zero-padded Hann-window FFT finds the in-band peak; parabolic interpolation of log magnitude refines it. The standard POS trace drives quality and beat detection. Because a noisy colour projection can occasionally select an octave, the reported rate is anchored to the affine-invariant green spectrum (with POS as fallback) and refined by a local sinusoidal least-squares fit over the fundamental and any in-band first harmonic. The last five valid estimates are median-smoothed. This makes the scale/offset property exact and keeps the 45–180 bpm property within ±2 bpm in the synthetic tests. Beat detection uses causal local maxima, a robust amplitude threshold and a refractory interval of 60% of the current beat period.

Quality combines spectral concentration (0.50), beat regularity (0.25), motion (0.10), exposure (0.05) and skin fraction (0.10). Spectral concentration subtracts a noise floor before scaling. The gate is a small time-based state machine so short dropouts do not flicker the displayed value.

## Browser engine
The ROI tracker draws the video into a small offscreen canvas, applies point-in-polygon and YCbCr tests, and computes moments in one pass. MediaPipe Tasks Vision and its models are lazy-loaded from CDN only when the real engine starts. ROI boxes are forehead and cheeks for face mode; palm uses the specified inset polygon. Auto prefers hand then face. A centre box is the flagged fallback. The engine owns and stops its camera stream.

The engine samples every video frame and runs DSP at 10 Hz over the current 10-second window. Signal events contain raw and filtered arrays at 30 Hz. Beat events are de-duplicated by source timestamp. Processing pauses when stopped.

## Verification
`synth` creates a shared illumination component plus a mostly-green pulse vector and seeded channel noise. Pure DSP tests use fast-check for rate range, jitter, noise, drift, scale/offset invariance, beat count, determinism, filter response and noise refusal. A CSV replay harness feeds the same `analyseFrames` path as the engine. The debug page records raw RGB with a reference bpm and plots raw green/POS live.

## Scope decisions
No chart library, UI framework, backend, storage, analytics, SpO2 or respiration estimate is included. Stretch sound/chime features are excluded from this build.
