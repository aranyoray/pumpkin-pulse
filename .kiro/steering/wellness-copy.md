---
inclusion: fileMatch
fileMatchPattern: "apps/**/*.{ts,tsx,html,md}"
---
# Copy rules

- Every user-visible string must pass `checkWellnessCopy(text)` from pulse-core (returns offending words; must be empty). Add a test that runs it over all UI strings.
- Never: healthy, unhealthy, normal, abnormal, risk, diagnosis, condition, disease, doctor, tachycardia, bradycardia, arrhythmia, AFib, or any promise that heart rate "will" change.
- High heart rate is framed playfully or neutrally ("the spirits are stirred", "your heart is quick today"), never as a warning.
- `WELLNESS_NOTICE` is visible on every screen.
