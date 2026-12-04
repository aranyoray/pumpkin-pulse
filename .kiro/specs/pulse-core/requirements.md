# pulse-core requirements

1. **PC-1 — Frame capture.** WHEN the camera is running THE SYSTEM SHALL timestamp frames from `requestVideoFrameCallback`, falling back to `performance.now()`, without assuming a fixed frame rate.
2. **PC-2 — Palm ROI.** WHERE palm mode is selected THE SYSTEM SHALL locate the hand with MediaPipe Hands and sample the polygon through landmarks 0, 1, 5, 9, 13 and 17, inset by 15%.
3. **PC-3 — Face ROI.** WHERE face mode is selected THE SYSTEM SHALL locate the face with MediaPipe Face Detector and sample forehead and cheek regions.
4. **PC-4 — Automatic ROI and fallback.** WHERE auto mode is selected THE SYSTEM SHALL prefer a visible palm and otherwise use the face; IF no detector succeeds THE SYSTEM SHALL use a fixed centre ROI and lower confidence.
5. **PC-5 — Skin-masked raw signal.** WHEN a frame is sampled THE SYSTEM SHALL apply a YCbCr skin mask inside the ROI and report mean RGB, timestamp, centroid, brightness and skin-pixel fraction.
6. **PC-6 — Uniform buffer.** WHILE processing THE SYSTEM SHALL retain a sliding 10-second window and linearly resample the real timestamps to 30 Hz.
7. **PC-7 — Pulse extraction.** WHERE green or POS extraction is selected THE SYSTEM SHALL produce the corresponding pulse trace, with POS as the default.
8. **PC-8 — Conditioning.** WHEN extracting pulse THE SYSTEM SHALL detrend and apply a zero-phase 0.7–3.0 Hz second-order Butterworth band-pass filter.
9. **PC-9 — Heart rate.** WHEN a spectral estimate is available THE SYSTEM SHALL use an interpolated FFT peak and the median of the last five estimates.
10. **PC-10 — Beat events.** WHEN a filtered pulse peak passes the refractory rule THE SYSTEM SHALL emit one beat event with a target latency below 300 ms.
11. **PC-11 — Quality.** WHEN processing a window THE SYSTEM SHALL expose spectral SNR, motion, exposure, skin fraction, inter-beat regularity and a weighted total, each in [0, 1].
12. **PC-12 — Refusal gate.** WHEN quality is at least 0.6 for 3 consecutive seconds THE SYSTEM SHALL report a number; IF quality is below 0.4 for 2 seconds THE SYSTEM SHALL return to `bpm: null`.
13. **PC-13 — Public API.** THE SYSTEM SHALL expose typed engine factories, events, wellness notice, copy checker, synthetic generator and pure DSP functions without requiring app access to internals.
14. **PC-14 — Mock engine.** WHEN `createMockEngine` is used THE SYSTEM SHALL implement the same event API deterministically and without a camera.
15. **PC-15 — Wellness copy.** WHEN text contains a configured banned medical term THE SYSTEM SHALL return every offending term and THE SYSTEM SHALL export a wellness notice for every app screen.
16. **PC-16 — Privacy and performance.** THE SYSTEM SHALL keep frames and signals on-device, perform no storage or analytics, and downsample ROI processing to target under 4 ms per frame on a mid-range laptop.
17. **PC-17 — Synthetic verification.** THE SYSTEM SHALL provide a seeded RGB signal generator supporting jitter, drift, noise and motion spikes.
18. **PC-18 — Replay verification.** THE SYSTEM SHALL parse recorded CSV traces and replay them through the same estimation path, with fixture error no greater than 5 bpm.
