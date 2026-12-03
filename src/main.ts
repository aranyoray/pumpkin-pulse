import {
  createMockEngine,
  createPulseEngine,
  type PulseEngine,
  type PulseSignal,
  type QualityReport,
} from '@seance/pulse-core';
import { UI_STRINGS } from './copy';
import { drawScene, drawTrace } from './scene';
import { createFortune, transition, type FortuneModel } from './state';
import { drawRoiOverlay } from './roiOverlay';

const phaseHint = (model: FortuneModel): string => {
  if (model.phase === 'summoning') return UI_STRINGS.summoning;
  if (model.phase === 'clearing') return UI_STRINGS.clearing;
  if (model.phase === 'reading' && model.bpm !== null) return UI_STRINGS.reading;
  if (model.phase === 'revealed') return '';
  const { exposure, motion, skinFraction } = model.quality.components;
  if (exposure < 0.45) return UI_STRINGS.moreLight;
  if (motion < 0.55) return UI_STRINGS.holdStill;
  if (skinFraction < 0.5) return UI_STRINGS.wholePalm;
  return UI_STRINGS.clouded;
};

export function mountApp(root: HTMLElement, search = window.location.search): () => void {
  const params = new URLSearchParams(search);
  const mock = params.get('mock') === '1';
  const seed = Number(params.get('seed') ?? 2026) || 2026;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let model = createFortune(seed);
  let estimatedBpm: number | null = null;
  let started = false;
  let proof = false;
  let debug = false;
  let lastBeatAt = Number.NEGATIVE_INFINITY;
  let latestSignal: PulseSignal = { raw: [], filtered: [], fs: 30 };
  let lastTick = performance.now() / 1000;
  let fps = 0;
  let renderFrames = 0;
  let fpsAt = lastTick;
  let animation = 0;
  let cursorTimer: ReturnType<typeof setTimeout> | undefined;

  root.innerHTML = `
    <canvas id="scene" aria-label="Animated crystal ball and candle"></canvas>
    <div class="vignette"></div>
    <header class="masthead"><h1>${UI_STRINGS.title}</h1><p>${UI_STRINGS.subtitle}</p></header>
    <div class="hud">
      <p id="hint" aria-live="polite"></p>
      <div id="reading" hidden><span id="bpm"></span><span id="reading-label"></span></div>
      <div id="fortune-panel"><p id="fortune" aria-live="polite"></p><button id="ask-again" type="button" hidden>${UI_STRINGS.askAgain}</button></div>
    </div>
    <div id="camera-wrap">
      <video id="camera" autoplay muted playsinline></video>
      <canvas id="roi-overlay" width="160" height="120"></canvas>
      <span id="capture-status" class="capture-status">${UI_STRINGS.captureOff}</span>
      <svg id="palm-guide" viewBox="0 0 100 120" aria-hidden="true"><path d="M27 110V50C27 42 20 39 17 31C14 22 23 18 28 26L32 35V13C32 6 41 5 42 13V33V9C42 2 51 2 52 10V32V7C52 0 61 1 61 9V34V15C61 8 69 10 68 18L64 40C71 46 73 58 71 70L66 100Z" fill="none" stroke="#e7c99c" stroke-width="2" stroke-dasharray="4 4"/></svg>
    </div>
    <div id="simulated" hidden>${UI_STRINGS.simulated}</div>
    <div id="debug" hidden><span id="debug-text"></span><canvas id="debug-trace" width="380" height="90"></canvas></div>
    <div id="start-overlay"><div class="card"><h2>${UI_STRINGS.title}</h2><p>${UI_STRINGS.subtitle}.<br>${UI_STRINGS.summoning}</p><button id="start" type="button">${UI_STRINGS.start}</button><p id="error" role="alert"></p></div></div>
    <p class="wellness">${UI_STRINGS.wellness}</p>
  `;

  const canvas = root.querySelector<HTMLCanvasElement>('#scene')!;
  const context = canvas.getContext('2d')!;
  const debugCanvas = root.querySelector<HTMLCanvasElement>('#debug-trace')!;
  const debugContext = debugCanvas.getContext('2d')!;
  const video = root.querySelector<HTMLVideoElement>('#camera')!;
  const roiOverlay = root.querySelector<HTMLCanvasElement>('#roi-overlay')!;
  const captureStatus = root.querySelector<HTMLElement>('#capture-status')!;
  const hint = root.querySelector<HTMLElement>('#hint')!;
  const reading = root.querySelector<HTMLElement>('#reading')!;
  const bpmOutput = root.querySelector<HTMLElement>('#bpm')!;
  const readingLabel = root.querySelector<HTMLElement>('#reading-label')!;
  const fortunePanel = root.querySelector<HTMLElement>('#fortune')!;
  const askAgain = root.querySelector<HTMLButtonElement>('#ask-again')!;
  const cameraWrap = root.querySelector<HTMLElement>('#camera-wrap')!;
  const simulated = root.querySelector<HTMLElement>('#simulated')!;
  const debugPanel = root.querySelector<HTMLElement>('#debug')!;
  const debugText = root.querySelector<HTMLElement>('#debug-text')!;
  const startOverlay = root.querySelector<HTMLElement>('#start-overlay')!;
  const startButton = root.querySelector<HTMLButtonElement>('#start')!;
  const errorText = root.querySelector<HTMLElement>('#error')!;

  const engine: PulseEngine = mock
    ? createMockEngine({ bpm: 72, quality: 0.9, seed })
    : createPulseEngine({ video, roi: 'auto', method: 'pos' });
  simulated.hidden = !mock;

  const reset = () => {
    model = createFortune(seed);
    estimatedBpm = null;
    if (mock && started) {
      model = transition(model, { type: 'roi', present: true, t: performance.now() / 1000 });
    }
  };

  const updateDom = (now: number) => {
    root.dataset.state = model.phase;
    root.classList.toggle('proof', proof);
    hint.textContent = phaseHint(model);
    const shownBpm = model.bpm ?? estimatedBpm;
    const approximate = model.bpm === null && estimatedBpm !== null;
    const revealNumber = shownBpm !== null && (
      proof || model.phase === 'reading'
      || (model.phase === 'clearing' && model.clearingStartedAt !== null && now - model.clearingStartedAt > 0.7)
    );
    reading.hidden = !(revealNumber || proof);
    if (revealNumber && shownBpm !== null) {
      bpmOutput.textContent = `${approximate ? '≈ ' : ''}${Math.round(shownBpm)}`;
      readingLabel.textContent = approximate ? UI_STRINGS.approx : proof ? UI_STRINGS.webcam : UI_STRINGS.beats;
    } else if (proof) {
      bpmOutput.textContent = '—';
      readingLabel.textContent = UI_STRINGS.waiting;
    } else {
      bpmOutput.textContent = '';
      readingLabel.textContent = '';
    }

    const showFortune = model.phase === 'revealed' && model.fortune !== null && model.bpm !== null;
    fortunePanel.replaceChildren();
    if (showFortune) {
      const rate = document.createElement('span');
      rate.className = 'rate';
      rate.textContent = String(Math.round(model.bpm!));
      const line = document.createElement('span');
      line.className = 'line';
      line.textContent = `The spirits say: ${model.fortune}`;
      fortunePanel.append('Your heart speaks at ', rate, ' beats. ', line);
    }
    askAgain.hidden = model.phase !== 'revealed';
    cameraWrap.classList.toggle('quiet', model.phase !== 'summoning');
    debugPanel.hidden = !debug;
    if (debug) {
      const q = model.quality.components;
      debugText.textContent = [
        `state ${model.phase}   fps ${fps.toFixed(0)}`,
        `quality ${model.quality.total.toFixed(2)}  spectral ${q.spectralSnr.toFixed(2)}  motion ${q.motion.toFixed(2)}`,
        `exposure ${q.exposure.toFixed(2)}  skin ${q.skinFraction.toFixed(2)}  regularity ${q.regularity.toFixed(2)}`,
        `bpm ${model.bpm === null ? 'null' : model.bpm.toFixed(1)}  fog ${model.fog.toFixed(2)}`,
      ].join('\n');
    }
  };

  const resize = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const frame = () => {
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, Math.max(0, now - lastTick));
    lastTick = now;
    if (mock && started) {
      model = transition(model, { type: 'roi', present: true, t: now });
    }
    model = transition(model, { type: 'tick', t: now, dt });
    updateDom(now);
    drawScene(context, window.innerWidth, window.innerHeight, {
      phase: model.phase,
      fog: model.fog,
      bpm: model.bpm,
      quality: model.quality,
      proof,
      reducedMotion,
      lastBeatAt,
    }, now);
    if (debug) drawTrace(debugContext, debugCanvas.width, debugCanvas.height, latestSignal.raw, latestSignal.filtered);
    renderFrames += 1;
    if (now - fpsAt >= 1) {
      fps = renderFrames / (now - fpsAt);
      renderFrames = 0;
      fpsAt = now;
    }
    animation = requestAnimationFrame(frame);
  };

  const start = async () => {
    if (started) return;
    started = true;
    startButton.disabled = true;
    startButton.textContent = UI_STRINGS.starting;
    captureStatus.textContent = UI_STRINGS.starting;
    errorText.textContent = '';
    if (mock) model = transition(model, { type: 'roi', present: true, t: performance.now() / 1000 });
    try {
      await engine.start();
      startOverlay.hidden = true;
      captureStatus.textContent = UI_STRINGS.captureLive;
    } catch {
      started = false;
      startButton.disabled = false;
      startButton.textContent = UI_STRINGS.retry;
      errorText.textContent = UI_STRINGS.cameraError;
      captureStatus.textContent = UI_STRINGS.captureError;
    }
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (event.code === 'KeyP') proof = !proof;
    if (event.code === 'KeyD') debug = !debug;
    if (event.code === 'KeyR') reset();
    if (event.code === 'KeyF') {
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        const request = document.documentElement.requestFullscreen?.();
        if (request) void request.catch(() => undefined);
      }
    }
  };
  const wakeCursor = () => {
    root.classList.remove('cursor-hidden');
    if (cursorTimer !== undefined) clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => root.classList.add('cursor-hidden'), 2000);
  };

  engine.on('quality', (quality: QualityReport) => {
    model = transition(model, { type: 'quality', quality, t: performance.now() / 1000 });
  });
  engine.on('bpm', ({ bpm }) => {
    model = transition(model, { type: 'bpm', bpm, t: performance.now() / 1000 });
  });
  engine.on('estimate', ({ bpm }) => {
    estimatedBpm = bpm;
  });
  engine.on('frame', (sampled) => {
    const present = !sampled.fallback || sampled.skinFraction > 0.15;
    model = transition(model, { type: 'roi', present, t: sampled.t });
    drawRoiOverlay(roiOverlay, sampled.roi, sampled.fallback);
    captureStatus.textContent = sampled.fallback ? UI_STRINGS.captureFallback : UI_STRINGS.captureLocked;
  });
  engine.on('signal', (signal) => {
    latestSignal = signal;
  });
  engine.on('beat', ({ t }) => {
    lastBeatAt = t;
  });
  engine.on('error', ({ message }) => {
    captureStatus.textContent = UI_STRINGS.captureError;
    if (!started) errorText.textContent = message;
  });

  startButton.addEventListener('click', start);
  askAgain.addEventListener('click', reset);
  window.addEventListener('keydown', onKey);
  window.addEventListener('mousemove', wakeCursor);
  window.addEventListener('resize', resize);
  resize();
  wakeCursor();
  updateDom(lastTick);
  animation = requestAnimationFrame(frame);
  void start();
  return () => {
    cancelAnimationFrame(animation);
    engine.stop();
    startButton.removeEventListener('click', start);
    askAgain.removeEventListener('click', reset);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('mousemove', wakeCursor);
    window.removeEventListener('resize', resize);
    if (cursorTimer !== undefined) clearTimeout(cursorTimer);
    root.replaceChildren();
  };
}
