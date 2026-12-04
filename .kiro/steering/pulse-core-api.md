---
inclusion: fileMatch
fileMatchPattern: "apps/**"
---
# Using pulse-core from an app

Apps import **only** from `@seance/pulse-core`. Never import from `pulse-core/src/dsp` or any internal path. If an app needs something the public API lacks, add it to pulse-core's public API in its own task, with tests and a README update.

```ts
import { createPulseEngine, createMockEngine, WELLNESS_NOTICE, checkWellnessCopy } from '@seance/pulse-core';

const engine = new URLSearchParams(location.search).has('mock')
  ? createMockEngine({ bpm: 72 })            // also show SIMULATED watermark
  : createPulseEngine({ video, roi: 'auto', method: 'pos' });

engine.on('beat',    ({ t }) => {});                       // one per heartbeat
engine.on('bpm',     ({ bpm, confidence }) => {});         // bpm is number | null
engine.on('quality', (q) => {});                           // q.total + components, 0..1
engine.on('signal',  ({ raw, filtered, fs }) => {});       // for visualisations
await engine.start(); engine.stop();
```

Hints from quality components (use these, reword to fit the costume):
- low exposure → "more light"
- motion → "hold still"
- low skin fraction → "show your whole palm / face"

Full reference: `packages/pulse-core/README.md`. Read it before designing a new app.
