import type { QualityReport } from '@seance/pulse-core';
import type { FortunePhase } from './state';

export interface SceneView {
  phase: FortunePhase;
  fog: number;
  bpm: number | null;
  quality: QualityReport;
  proof: boolean;
  reducedMotion: boolean;
  lastBeatAt: number;
}

const circle = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
};

export function drawScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  view: SceneView,
  now: number,
): void {
  ctx.clearRect(0, 0, width, height);
  const background = ctx.createRadialGradient(width * 0.5, height * 0.42, 0, width * 0.5, height * 0.45, Math.max(width, height) * 0.75);
  background.addColorStop(0, '#191318');
  background.addColorStop(0.45, '#0c0b10');
  background.addColorStop(1, '#030304');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const portrait = width < 620;
  const ballRadius = view.proof
    ? Math.min(width, height) * 0.12
    : portrait
      ? Math.min(width * 0.37, height * 0.22)
      : Math.min(width * 0.24, height * 0.27);
  const ballX = width * 0.5;
  const ballY = view.proof ? height * 0.27 : portrait ? height * 0.36 : height * 0.43;
  const pulseGlow = 0.5 + 0.5 * Math.sin(now * 0.8);

  // Ambient halo.
  const halo = ctx.createRadialGradient(ballX, ballY, ballRadius * 0.2, ballX, ballY, ballRadius * 1.8);
  halo.addColorStop(0, `rgba(160, 107, 150, ${0.1 + view.quality.total * 0.12})`);
  halo.addColorStop(0.55, 'rgba(92, 55, 100, 0.06)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(ballX - ballRadius * 2, ballY - ballRadius * 2, ballRadius * 4, ballRadius * 4);

  // Crystal body.
  ctx.save();
  circle(ctx, ballX, ballY, ballRadius);
  ctx.clip();
  const glass = ctx.createRadialGradient(
    ballX - ballRadius * 0.3, ballY - ballRadius * 0.35, ballRadius * 0.05,
    ballX, ballY, ballRadius,
  );
  glass.addColorStop(0, '#24303a');
  glass.addColorStop(0.45, '#121722');
  glass.addColorStop(1, '#05060b');
  ctx.fillStyle = glass;
  ctx.fillRect(ballX - ballRadius, ballY - ballRadius, ballRadius * 2, ballRadius * 2);

  // Slow star field visible through clear glass.
  ctx.fillStyle = `rgba(210, 220, 255, ${0.18 + (1 - view.fog) * 0.4})`;
  for (let index = 0; index < 34; index += 1) {
    const angle = index * 2.39996;
    const radius = ballRadius * (0.12 + ((index * 37) % 78) / 100);
    const x = ballX + Math.cos(angle) * radius;
    const y = ballY + Math.sin(angle) * radius * 0.8;
    circle(ctx, x, y, index % 5 === 0 ? 1.3 : 0.7);
    ctx.fill();
  }

  // Layered fog. Reduced motion fades the same layers without moving them.
  const time = view.reducedMotion ? 0 : now;
  for (let layer = 0; layer < 7; layer += 1) {
    const drift = time * (0.08 + layer * 0.013) * (layer % 2 === 0 ? 1 : -1);
    const fx = ballX + Math.sin(drift + layer * 1.7) * ballRadius * 0.48;
    const fy = ballY + Math.cos(drift * 1.3 + layer) * ballRadius * 0.34;
    const fog = ctx.createRadialGradient(fx, fy, 0, fx, fy, ballRadius * (0.45 + layer * 0.06));
    const alpha = view.fog * (0.18 + layer * 0.018);
    fog.addColorStop(0, `rgba(205, 211, 222, ${alpha})`);
    fog.addColorStop(0.5, `rgba(139, 145, 163, ${alpha * 0.72})`);
    fog.addColorStop(1, 'rgba(70, 72, 88, 0)');
    ctx.fillStyle = fog;
    ctx.fillRect(ballX - ballRadius, ballY - ballRadius, ballRadius * 2, ballRadius * 2);
  }
  ctx.restore();

  // Rim and glass highlight.
  circle(ctx, ballX, ballY, ballRadius);
  ctx.strokeStyle = 'rgba(198, 188, 215, 0.34)';
  ctx.lineWidth = Math.max(2, ballRadius * 0.018);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius * 0.88, Math.PI * 1.05, Math.PI * 1.55);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = Math.max(1, ballRadius * 0.014);
  ctx.stroke();

  // Candle.
  const candleX = portrait ? width * 0.78 : Math.min(width - 90, ballX + ballRadius * 1.65);
  const candleY = portrait ? height * 0.68 : ballY + ballRadius * 0.72;
  const scale = Math.max(0.7, Math.min(1.35, Math.min(width, height) / 700));
  const lit = view.phase === 'clearing' || view.phase === 'reading' || view.phase === 'revealed';
  const beatAge = now - view.lastBeatAt;
  const beatImpulse = beatAge >= 0 && beatAge < 1 ? Math.exp(-beatAge / 0.25) : 0;
  const idle = view.reducedMotion ? 1 : 0.94 + Math.sin(now * 11) * 0.035 + Math.sin(now * 17.3) * 0.025;

  if (lit) {
    const glow = ctx.createRadialGradient(candleX, candleY - 56 * scale, 0, candleX, candleY - 56 * scale, 115 * scale);
    glow.addColorStop(0, `rgba(255, 178, 84, ${0.25 + beatImpulse * 0.24})`);
    glow.addColorStop(1, 'rgba(255, 126, 42, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(candleX - 120 * scale, candleY - 180 * scale, 240 * scale, 240 * scale);
  }

  ctx.fillStyle = '#d8c5a5';
  ctx.beginPath();
  ctx.roundRect(candleX - 18 * scale, candleY - 42 * scale, 36 * scale, 84 * scale, 7 * scale);
  ctx.fill();
  ctx.fillStyle = '#8d7458';
  ctx.fillRect(candleX - 2 * scale, candleY - 51 * scale, 4 * scale, 12 * scale);

  if (lit) {
    const motionImpulse = view.reducedMotion ? 0 : beatImpulse;
    const flameHeight = (32 + motionImpulse * 34) * scale * idle;
    const flameWidth = (12 + motionImpulse * 6) * scale;
    const gradient = ctx.createLinearGradient(candleX, candleY - 50 * scale - flameHeight, candleX, candleY - 45 * scale);
    gradient.addColorStop(0, '#fff4bd');
    gradient.addColorStop(0.45, '#ffc06a');
    gradient.addColorStop(1, '#e66d35');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(candleX, candleY - 50 * scale - flameHeight);
    ctx.bezierCurveTo(
      candleX + flameWidth * 1.2, candleY - 50 * scale - flameHeight * 0.45,
      candleX + flameWidth, candleY - 48 * scale,
      candleX, candleY - 45 * scale,
    );
    ctx.bezierCurveTo(
      candleX - flameWidth, candleY - 48 * scale,
      candleX - flameWidth * 1.1, candleY - 50 * scale - flameHeight * 0.45,
      candleX, candleY - 50 * scale - flameHeight,
    );
    ctx.fill();
  }

  // Table shadow and a touch of drifting dust.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(candleX, candleY + 46 * scale, 58 * scale, 10 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!view.reducedMotion) {
    ctx.fillStyle = `rgba(222, 185, 136, ${0.08 + pulseGlow * 0.05})`;
    for (let index = 0; index < 14; index += 1) {
      const x = (index * 173 + now * (4 + index)) % width;
      const y = (index * 97 + Math.sin(now * 0.3 + index) * 20) % height;
      circle(ctx, x, y, 1);
      ctx.fill();
    }
  }
}

export function drawTrace(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  raw: readonly number[],
  filtered: readonly number[],
): void {
  ctx.fillStyle = '#080a0d';
  ctx.fillRect(0, 0, width, height);
  const plot = (values: readonly number[], colour: string, gain: number) => {
    if (values.length < 2) return;
    const max = Math.max(1e-6, ...values.map((value) => Math.abs(value)));
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    values.forEach((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height / 2 - (value / max) * gain * height * 0.42;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  plot(raw, '#6c8f83', 0.8);
  plot(filtered, '#efb36d', 1);
}
