# Pumpkin Pulse — Kiroween 2026 demo script (target 2:50)

Solo video for the standalone `pumpkin-pulse` repo. ~385 spoken words at ~140 wpm.
Read it out loud twice before recording. Words in [brackets] come from real takes —
never say a number you didn't record.

**Kiroween compliance (rules checked 2026-12-04):**
- Under 3:00 — judges are not required to watch past three minutes.
- Shows the app functioning on the device it was built for: a laptop browser + webcam.
- End-to-end: camera → capture → approximate reading → gated reveal → fortune.
- Pitch states the problem, who it's for, and why it matters (Presentation criterion).
- No third-party trademarks, no copyrighted music. Use original or CC0 audio only.
- Upload to YouTube as **public**, link it on the Devpost form.

---

## 0:00–0:12 | Cold open
**On screen:** Dark room, one warm lamp. A hand rises toward the laptop. The crystal
ball is thick with fog, candle unlit. First frame = the foggy ball. No title card.
**Say:** "Every fortune teller says they can read your palm. This one actually can."
**Caption:** same as spoken.

## 0:12–0:35 | The reveal and the proof
**On screen:** The fog parts on its own. The candle catches and starts flickering.
A bpm appears in the ball. Cut to proof mode (`P`): big webcam number, fingertip
oximeter right beside it, both readable. **Hold ≥ 4 seconds.**
**Say:** "No sensors. Just a webcam. Every flicker of that candle is my real
heartbeat, picked up from colour changes in my skin too small for your eye to see.
Here's a fingertip oximeter next to it: [72] on the webcam, [72] on the clip."
**Caption:** "Webcam [72] · Oximeter [72]"

## 0:35–0:55 | Under the costume
**On screen:** Debug overlay (`D`). Raw trace wobbling, then the clean filtered
pulse with beat marks. Quality meter rises; the ball clears as it crosses the line.
Cover the palm halfway: quality drops, the ball fogs again, hint "Hold still, mortal".
**Say:** "Underneath the costume is a pulse engine. It finds your palm, averages the
skin colour every frame, filters out everything that isn't a heartbeat, and scores
the signal. If it isn't clean, it refuses to answer. The ball stays cloudy. The app
never guesses."
**Caption:** "Track skin → filter light → find beats → refuse to guess"

## 0:55–1:15 | Fast, and honest about it
**On screen:** Fresh load. Capture pill flips to "Palm / face captured" and an
approximate `≈` reading appears within a second or two. Hold still; it settles into
the final gated number. Dim the lamp — the reading survives. Show the capture
outline staying crisp (no blur) as the hand moves.
**Say:** "It starts the moment it sees you. You get an approximate reading right away,
marked with a tilde, and the final number only when the signal earns it. It's built
for real rooms — low light, an ordinary laptop camera, a moving hand."
**Caption:** "≈ approximate first · gated final · on-device"

## 1:15–2:05 | Built with Kiro
**On screen, in order, zoomed so text is readable:**
1. (1:15) `.kiro/specs` — requirements.md scrolling, EARS lines visible
   (e.g. "WHEN quality < 0.6 THE SYSTEM SHALL report bpm as null").
2. (1:25) `tasks.md` ticking off, 8× (label "8×").
3. (1:35) Terminal: `pnpm test` — 29 tests passed across 8 files. Highlight the
   line `72 bpm reads 72 under noise`.
4. (1:45) `.kiro/steering/` files, then the Agent Hooks panel.
5. (1:52) **Live hook moment:** in `src/fortunes.ts`, type "Your heart rate is
   normal". Save. The copy guard fires and rewrites it to a spooky,
   non-medical line (8× if slow).
6. (2:00) `git log --oneline` — the standalone history scrolls.
**Say:** "I built it spec-first in Kiro. Requirements, then a design, then small
tasks Kiro worked through one at a time. Instead of a few example tests, Kiro wrote
property tests — thousands of random synthetic heartbeats with noise, drift and
shaky frame rates — and the engine still reads seventy-two as seventy-two.
Steering files hold the rules: never show a number on a bad signal, never use
medical language. Hooks enforce them. Watch — I write 'your heart rate is normal',
save, and Kiro catches it and rewrites it."
**Caption:** "Spec → tasks → property tests → steering → hooks"

## 2:05–2:35 | One skeleton, two costumes
**On screen:** Split screen: `import { createPulseEngine } from '@seance/pulse-core'`
at the top of this app, then the same import in Breathing Coach. Five-second flash
of the breathing circle and its live trace. Back to the pumpkin.
**Say:** "Pumpkin Pulse is one costume on a skeleton template. The same pulse engine
lives in a calm, one-minute breathing coach — same import, same quality gate,
completely different product. The engine is vendored right into each repo, so both
apps stand alone. Anyone can build a pulse-aware app on it: games, relaxation,
interactive art, with nothing but the camera people already have. Everything stays
on your device. It's a wellness number, not a diagnosis."
**Caption:** "Same pulse-core · two standalone apps · on-device"

## 2:35–2:55 | Close
**On screen:** Back to the dark room. Candle flickers a few more beats. Lower the
hand — fog rolls in, candle goes out. Title card: **Pumpkin Pulse**,
github.com/aranyoray/pumpkin-pulse.
**Say:** "Pumpkin Pulse. Your heartbeat, summoned from a webcam."
**Caption:** "Pumpkin Pulse · github.com/aranyoray/pumpkin-pulse"

---

## Shot list (tick while filming)
- [ ] Foggy ball → clear, candle beating (2–3 takes)
- [ ] Proof mode (`P`) + oximeter, both numbers readable, ≥ 4 s
- [ ] Debug overlay (`D`): raw → filtered, quality drop + hint
- [ ] Approximate `≈` reading → gated final; lamp dimmed
- [ ] Crisp capture outline while the hand moves
- [ ] Kiro: spec scroll, tasks ticking, `pnpm test` (29 passed), steering, hooks panel
- [ ] Kiro: copy-guard hook catching a bad line, live
- [ ] Split screen: same `@seance/pulse-core` import in both repos
- [ ] `git log --oneline` scroll
- [ ] Candle-out ending + title card

## Edit checklist
- Total ≤ 2:55 (hard limit 3:00). Narration recorded first, video cut to it.
- Original or CC0 music only, ~-20 dB under voice. No third-party trademarks.
- Captions burned in. Speed labels on every sped-up clip ("4×", "8×").
- Screen recordings bright and sharp, 1080p30. Story shots warm and dark.
- If a real-camera take fails, `?mock=1` is allowed only with the SIMULATED
  watermark visible on screen — never pass it off as a real reading.
