---
inclusion: always
---
# Séance Kit — product

Séance Kit is a template for building pulse-aware web apps. `packages/pulse-core` reads heart rate from an ordinary webcam (remote photoplethysmography); each app in `apps/` wears a different "costume" on top of it.

Shipped apps:
- `apps/fortune` — spooky palm reader: cloudy crystal ball until the signal is clean, candle flickers on every beat.
- `apps/breathe` — calm one-minute breathing coach with a live heart-rate trace.

Principles every app must keep:
1. **Refuse rather than guess.** Never show a bpm while the engine reports `null`. Show a hint instead.
2. **Wellness, not medicine.** Heart rate is a wellness number. Always display `WELLNESS_NOTICE`. No diagnosis, no SpO2, no claims about health.
3. **On-device only.** No backend, no storage, no analytics. Frames never leave the browser.
4. **Honest demos.** Mock engine only behind `?mock=1`, with a visible SIMULATED watermark.
5. **Readable on video.** Every app must work at 1920×1080 and in phone portrait.
