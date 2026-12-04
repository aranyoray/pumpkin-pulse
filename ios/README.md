# Pumpkin Pulse for iOS

A native SwiftUI clone of [Pumpkin Pulse](https://github.com/aranyoray/pumpkin-pulse).
Hold your palm or face to the iPhone camera and the pumpkin reads the tiny colour
changes your blood makes in your skin, then reveals a fortune timed to your own
heartbeat.

Everything runs on-device. No backend, no storage, no analytics, no frame upload.

## Features

- Live camera preview with a crisp tracked ROI outline and a capture-status pill.
- Vision face/hand tracking — the reading only starts when someone is actually
  in frame, and the sampled region follows them.
- On-device pulse engine: green-channel sampling of the guide region, band-pass
  filtering (0.75–3.5 Hz), zero-padded FFT rate estimation, peak-prominence
  quality score.
- Approximate `≈` reading while the signal settles; the final number is gated
  behind the same quality threshold as the web engine (0.6).
- Crystal ball that clears as signal quality rises, a candle that flickers on
  each detected beat, and wellness-safe fortunes.

## Capture pipeline

Frames are normalised once into a deterministic portrait stage
(`CIImage.oriented(.leftMirrored)`), Vision detects a face or hand on that stage,
and the detected rectangle is mapped 1:1 into stage pixels and sampled for the
green channel. The preview uses the same orientation, so the green ROI outline
you see is exactly the region being measured. When detection drops out, sampling
falls back to the centre guide, and the quality gate suppresses the reading.

This is verified end-to-end in the test suite: synthetic video frames with a
known pulse driven through normalisation, ROI sampling, filtering, FFT, and
gating. Real-camera accuracy on physical hardware is still unverified — the
simulator has no camera.

## Requirements

- Xcode 27+ (Swift 6.4), iOS 17+ deployment target.
- [XcodeGen](https://github.com/yonaskolb/XcodeGen) to regenerate the project
  from `project.yml` (the generated `.xcodeproj` is also checked in).
- A physical iPhone for real readings — the simulator has no camera. The app
  launches in the simulator but the preview stays blank and no pulse is read.

## Run

```bash
xcodegen generate          # only if project.yml changed
open PumpkinPulse.xcodeproj
```

Select your iPhone and Run. Allow camera access. Centre your palm or face in the
guide and hold still: `≈` appears first, then the gated final reading.

## Test

```bash
xcodebuild -project PumpkinPulse.xcodeproj -scheme PumpkinPulse \
  -sdk iphonesimulator -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  test CODE_SIGNING_ALLOWED=NO
```

Eight tests cover the DSP, geometry, and full pipeline: a synthetic 72 bpm pulse
reads 72, pure noise stays below the estimate gate, the band-pass filter passes
the pulse band, the orientation/normalisation stage maps pixels correctly, ROI
sampling ignores background, and 10 seconds of synthetic video frames driven
through the whole engine produce a gated 72 bpm reading.

## Project layout

- `PumpkinPulse/PulseEngine.swift` — camera, Vision presence, DSP, quality gates
  (shared design with the web `pulse-core`, vendored per app).
- `PumpkinPulse/CameraPreview.swift` — preview layer + centre capture guide.
- `PumpkinPulse/ContentView.swift` — ball, candle, capture UI, fortune flow.
- `PumpkinPulse/Fortunes.swift` — every user-visible string.
