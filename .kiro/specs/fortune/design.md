# fortune design

## State and data flow
`state.ts` is a pure reducer. Actions are ROI presence, quality, gated bpm, clock tick and reset. A 1.5-second clearing timer leads to reading; an 8-second range tracker (max − min ≤ 6) leads to revealed. The reducer, not the renderer, enforces refusal: null bpm returns to clouded, and three seconds without ROI returns to summoning. Fog is eased in the reducer and clamped to [0, 1]. `fortunes.ts` uses a stable FNV-style hash of seed and band, so a take is repeatable.

`main.ts` is the only DOM wiring module. It creates either the real engine or the mock, forwards public engine events into the reducer, and updates text/canvas from the model. The mock refreshes ROI presence because it has no camera frames. The real engine uses palm/face auto ROI. `scene.ts` draws the ball, layered fog, candle and debug traces; `styles.css` handles responsive layout, proof mode and reduced-motion presentation.

## Visual choices
Canvas 2D is used instead of a WebGL shader to keep the build small and reliable. Seven radial-gradient fog layers provide a soft cloudy ball; reduced motion freezes their positions. The candle is a canvas flame with a 250 ms exponential beat impulse and a small sinusoidal idle component. DOM text remains accessible and crisp at recording resolution. Proof mode hides decorative copy and enlarges the same gated number rather than creating a separate reading path.

The app uses Cinzel from Google Fonts with Georgia as fallback. No UI framework, chart library, sound, particles, backend, storage or analytics is included.

## Verification
State tests cover every transition and use fast-check for fog bounds, null refusal and stable-time refusal. Fortune tests cover all 30 lines, all five bands, every integer bpm from 30 to 220, wellness copy and deterministic selection. A happy-dom smoke test mounts the real app with `?mock=1` and advances to revealed.
