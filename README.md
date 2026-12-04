# Pumpkin Pulse

A Halloween fortune teller that reads your pulse through your palm. Hold your palm
up to an ordinary webcam and the pumpkin listens for the tiny colour changes your
blood makes in your skin, then reveals a fortune timed to your own heartbeat.

Everything runs on-device in the browser. There is no backend, no storage, no
analytics, and no frame ever leaves your machine.

## Quick start

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

Allow camera access when prompted. Offer your whole palm (or your face) to the
camera and hold still — the reading starts as soon as a palm or face is captured,
with an approximate `≈` rate while the signal settles and a final gated value once
it is clean.

Other scripts:

```bash
pnpm test       # vitest, includes the vendored engine suite
pnpm build      # static export to out/
```

## How it works

- `app/` — Next.js app router shell, layout, global styles, favicon.
- `src/main.ts` — camera lifecycle, capture flow, ROI overlay, reading UI.
- `src/scene.ts` — the pumpkin scene: cloudy crystal ball, beat-driven candle.
- `src/state.ts` — reading state machine (summoning → reading → reveal).
- `src/fortunes.ts` / `src/copy.ts` — fortune text and every user-visible string.
- `src/roiOverlay.ts` — crisp palm/face capture outline drawn at native preview
  resolution (no blur, no green fill).
- `vendor/pulse-core/` — the pulse engine, vendored in-tree so this project is
  fully standalone. Imported as `@seance/pulse-core` via a `file:` dependency.

The engine samples the webcam, extracts a pulse trace (POS / green channel), and
refuses to report a final rate until the signal is clean enough. Approximate
readings are surfaced through the engine's `estimate` event while the gated `bpm`
event controls the final reveal. MediaPipe loads through a native browser module
script (`public/mediapipe-loader.js`) so the bundler never rewrites the CDN import.

## Privacy

All processing is local. Video frames are analysed in memory and discarded.
Nothing is uploaded, recorded, or persisted.

## Notes

This project was split out of the `seance-kit` monorepo as an independent app
with its own history. The engine lives in `vendor/pulse-core` (same public API as
before) so existing imports keep working unchanged.

## Native iOS app

A SwiftUI version of Pumpkin Pulse lives in [`ios/`](ios/README.md). It mirrors
the web engine's design — camera → Vision face/hand tracking → band-pass filter
→ FFT rate estimation → quality gate — and the same `≈`-then-gated reading
contract. Open `ios/PumpkinPulse.xcodeproj` in Xcode 27+. A physical iPhone is
required for real readings; the simulator has no camera.
