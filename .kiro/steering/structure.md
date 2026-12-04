---
inclusion: always
---
# Repo structure

```
packages/pulse-core/        engine + DSP (public API in src/index.ts, docs in README.md)
apps/<name>/
  app/layout.tsx          root layout and global CSS
  app/page.tsx            client mount point only
  app/globals.css         app styles
  public/mediapipe-loader.js native CDN loader (copy for new apps)
  src/main.ts             browser wiring, mounted from useEffect
  src/state.ts            pure state machine
  src/*.ts                other pure logic
  src/*.test.ts           unit + property tests
  next.config.ts
  tsconfig.json
  package.json            name "@seance/<name>", depends on "@seance/pulse-core": "workspace:*"
.kiro/specs/<name>/       requirements.md, design.md, tasks.md
```

Copy `apps/breathe` as the reference for Next config files (next.config, tsconfig, package.json, test setup). Copy `apps/fortune` for mock-engine wiring and recording helpers.
