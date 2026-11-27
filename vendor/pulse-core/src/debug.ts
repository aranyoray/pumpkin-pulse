import { createPulseEngine, framesToCsv, WELLNESS_NOTICE, type PulseEngine, type RgbFrame } from './index';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = byId<HTMLVideoElement>('video');
const canvas = byId<HTMLCanvasElement>('trace');
const context = canvas.getContext('2d')!;
const status = byId<HTMLOutputElement>('status');
const bpmOutput = byId<HTMLOutputElement>('bpm');
const qualityOutput = byId<HTMLOutputElement>('quality');
const startButton = byId<HTMLButtonElement>('start');
const stopButton = byId<HTMLButtonElement>('stop');
const downloadButton = byId<HTMLButtonElement>('download');
const roi = byId<HTMLSelectElement>('roi');
const method = byId<HTMLSelectElement>('method');
const reference = byId<HTMLInputElement>('reference');
let engine: PulseEngine | undefined;
let recorded: RgbFrame[] = [];

const draw = (raw: number[], filtered: number[]) => {
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#090b0e';
  context.fillRect(0, 0, width, height);
  const plot = (values: number[], colour: string, scale: number) => {
    if (values.length < 2) return;
    context.strokeStyle = colour;
    context.lineWidth = 2;
    context.beginPath();
    values.forEach((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height / 2 - value * scale * height * 0.4;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
  };
  const maxRaw = Math.max(0.001, ...raw.map((value) => Math.abs(value)));
  plot(raw, '#5c8f80', 0.45 / maxRaw);
  plot(filtered, '#f2b36d', 3.5);
};

startButton.addEventListener('click', async () => {
  recorded = [];
  downloadButton.disabled = true;
  engine?.stop();
  engine = createPulseEngine({
    video,
    roi: roi.value as 'palm' | 'face' | 'auto',
    method: method.value as 'green' | 'pos',
  });
  engine.on('frame', (frame) => {
    recorded.push({ t: frame.t, r: frame.r, g: frame.g, b: frame.b });
    if (recorded.length > 30 * 60) recorded.shift();
  });
  engine.on('signal', ({ raw, filtered }) => draw(raw, filtered));
  engine.on('bpm', ({ bpm }) => {
    bpmOutput.value = bpm === null ? '—' : bpm.toFixed(1);
  });
  engine.on('quality', (quality) => {
    qualityOutput.value = quality.total.toFixed(2);
  });
  engine.on('error', ({ message }) => {
    status.value = message;
  });
  try {
    await engine.start();
    status.value = WELLNESS_NOTICE;
    startButton.disabled = true;
    stopButton.disabled = false;
    downloadButton.disabled = false;
  } catch {
    status.value = 'Camera unavailable. Check browser permission and localhost/HTTPS.';
  }
});

stopButton.addEventListener('click', () => {
  engine?.stop();
  startButton.disabled = false;
  stopButton.disabled = true;
  status.value = 'Camera off';
});

downloadButton.addEventListener('click', () => {
  const referenceBpm = reference.value === '' ? null : Number(reference.value);
  const blob = new Blob([framesToCsv(recorded, referenceBpm)], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pulse-replay-${referenceBpm ?? 'unknown'}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
});
