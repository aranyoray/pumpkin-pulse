# fortune requirements

1. **F-1 — State flow.** THE SYSTEM SHALL model summoning, clouded, clearing, reading and revealed as a pure state machine.
2. **F-2 — Summoning.** WHEN no palm or face is available THE SYSTEM SHALL show “Offer your palm to the glass…” and a mirrored camera guide.
3. **F-3 — Clouded.** WHEN an ROI is present but bpm is null THE SYSTEM SHALL keep the ball cloudy, map fog to `1 - quality.total`, and show one quality-derived hint.
4. **F-4 — Clearing.** WHEN bpm becomes non-null THE SYSTEM SHALL part the fog over 1.5 seconds and light the candle.
5. **F-5 — Reading.** WHEN clearing completes THE SYSTEM SHALL show the gated bpm and keep it until the range is at most 6 bpm for 8 seconds.
6. **F-6 — Revealed.** WHEN the stable interval completes THE SYSTEM SHALL show a deterministic playful line and the bpm, and keep the candle beating.
7. **F-7 — Refusal and recovery.** IF bpm becomes null THE SYSTEM SHALL return to clouded within one tick; IF the ROI is absent for over 3 seconds THE SYSTEM SHALL return to summoning.
8. **F-8 — Scene.** THE SYSTEM SHALL render a full-screen near-black crystal-ball scene with animated fog and a warm candle using canvas.
9. **F-9 — Candle.** WHEN a beat event arrives THE SYSTEM SHALL spike flame brightness and height with a decay of about 250 ms, with gentle idle flicker between beats.
10. **F-10 — Responsive and reduced motion.** THE SYSTEM SHALL work at 1920×1080 and phone portrait; WHERE reduced motion is requested THE SYSTEM SHALL replace swirling and flame motion with fades/brightness.
11. **F-11 — Fortunes.** THE SYSTEM SHALL provide at least 30 lines across five bpm bands, deterministic by seed, with no banned wellness terms.
12. **F-12 — Recording helpers.** THE SYSTEM SHALL support D debug, P proof mode, R reset, F fullscreen and cursor hiding; proof mode SHALL show the bpm huge with “webcam”.
13. **F-13 — Honest mock.** WHERE `?mock=1` is present THE SYSTEM SHALL use the mock engine and show a large SIMULATED watermark; no other query enables it.
14. **F-14 — Wellness.** THE SYSTEM SHALL show `WELLNESS_NOTICE` on every screen and test every UI string with `checkWellnessCopy`.
15. **F-15 — Public engine only.** THE SYSTEM SHALL import only from `@seance/pulse-core` and never from internal DSP paths.
16. **F-16 — Verification.** THE SYSTEM SHALL property-test null refusal, stable-time refusal and fog bounds, test every fortune and transition, and smoke-test mock mode to revealed.
