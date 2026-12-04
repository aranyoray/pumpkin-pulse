# breathe design

## State and timing
`state.ts` is a discriminated union: settle, session, summary. `receiveBpm` stores only the latest gated reading; `tick` performs time-driven transitions. Settle starts a 10-second collection at the first non-null reading and times out after 45 seconds without one. Session samples at 1 Hz into `{t, bpm: number | null}`; stale gaps are stored as null rather than filled. The summary uses the settle baseline as start and the last-10-second median as end.

`breath.ts` computes a repeating 4 s/6 s clock with wrapped phase and progress. `circleScale` uses a smoothstep ease. `summary.ts` filters nulls, computes coverage from expected one-second slots, and returns an `insufficient` variant below 50%. `chart.ts` maps samples to independent segments: every null breaks the current segment, so the renderer never interpolates across a gap. Phase bands are generated from the same breath config as the circle.

## UI
The app is plain TypeScript with a light CSS theme. `main.ts` binds the pure state to three screens and the public engine events. Canvas rendering is isolated in `chartView.ts`. Reduced motion swaps circle scaling for opacity while keeping labels and countdown. D/R/F are recording helpers; the mock watermark is controlled solely by `?mock=1`.

## Verification
Fast-check covers exact 10-second periodicity, 4-second inhale, [0,1] progress, boundary continuity, monotonic scale, null-safe summaries, delta identity, coverage bounds, insufficient threshold and chart gaps. Unit tests cover duration parsing and the 45-second timeout. A happy-dom smoke test runs the mock through settle and session to summary. All UI strings are checked with the shared wellness checker.
