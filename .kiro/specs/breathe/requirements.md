# breathe requirements

1. **B-1 — Settle.** WHEN a session begins THE SYSTEM SHALL wait for gated bpm and collect 10 seconds of readings; the baseline SHALL be their median.
2. **B-2 — Settle feedback.** WHILE settling THE SYSTEM SHALL show signal quality and plain-language hints; IF no gated bpm arrives within 45 seconds THE SYSTEM SHALL show a gentle retry message.
3. **B-3 — Session length.** THE SYSTEM SHALL run 60 seconds by default and accept `?duration=` in seconds clamped to 30–300.
4. **B-4 — Paced breathing.** WHILE in session THE SYSTEM SHALL show a 4-second inhale and 6-second exhale, with ease-in-out circle, labels and countdown.
5. **B-5 — Live chart.** THE SYSTEM SHALL plot gated bpm at 1 Hz on a hand-drawn canvas, leave gaps for null values, shade breath phases and draw the baseline.
6. **B-6 — Chart range.** THE SYSTEM SHALL start the y-axis at baseline ±12 bpm and widen it to include every gated reading.
7. **B-7 — Summary.** WHEN the session ends THE SYSTEM SHALL show baseline, median of the last 10 seconds, delta, full trace and coverage.
8. **B-8 — Insufficient signal.** IF coverage is below 50% THE SYSTEM SHALL show “Not enough clean signal to summarise this session” instead of numbers.
9. **B-9 — Visuals and motion.** THE SYSTEM SHALL use a light calm theme, work at 1920×1080 and phone portrait, and replace circle scaling with opacity under reduced motion.
10. **B-10 — Recording helpers.** THE SYSTEM SHALL support D debug, R reset, F fullscreen and cursor hiding.
11. **B-11 — Honest mock.** WHERE `?mock=1` is present THE SYSTEM SHALL use the mock engine and show a large SIMULATED watermark.
12. **B-12 — Wellness.** THE SYSTEM SHALL show `WELLNESS_NOTICE` throughout and never promise a heart-rate change.
13. **B-13 — Public engine only.** THE SYSTEM SHALL import only from `@seance/pulse-core`, including the shared `checkWellnessCopy` utility.
14. **B-14 — Pure logic.** THE SYSTEM SHALL expose pure `breathPhase`, `circleScale`, `summarise`, chart geometry and session state functions.
15. **B-15 — Verification.** THE SYSTEM SHALL property-test period, progress, scale monotonicity, null handling, coverage, gaps and timeout, test all UI strings, and smoke-test mock mode to summary.
