---
inclusion: always
---
# Tech stack

- pnpm workspace, TypeScript `strict`, Next.js App Router, React, Vitest, fast-check.
- Apps use client components only as a thin mount point; app logic stays in plain TS modules with canvas/SVG. No chart libraries.
- Next static export (`output: 'export'`) keeps deployment static. Vite remains only for the pulse-core debug page and Vitest.
- Fonts via `next/font` or Google Fonts only. No other runtime network dependencies except MediaPipe tasks-vision (loaded by pulse-core).
- Commands: `pnpm i`, `pnpm -r test`, `pnpm --filter <app> dev`, `pnpm -r build`, `pnpm build:site`.
- Every app keeps its logic in pure, DOM-free modules under `src/` and tests them with fast-check properties, not just examples.
