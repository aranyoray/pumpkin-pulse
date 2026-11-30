// Native browser module: intentionally outside the Next.js bundle so the
// MediaPipe ES module loads from its CDN exactly as published.
import * as vision from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs';

window.__seanceVision = vision;
