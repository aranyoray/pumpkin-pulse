import type { RoiPoint } from '@seance/pulse-core';

/** Draw normalised palm/face ROI polygons over the mirrored camera preview. */
export function drawRoiOverlay(
  canvas: HTMLCanvasElement,
  roi: readonly (readonly RoiPoint[])[] | undefined,
  fallback: boolean,
): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.clearRect(0, 0, width, height);
  if (!roi || roi.length === 0) return;
  context.lineWidth = 2 * ratio;
  context.strokeStyle = fallback ? 'rgba(240, 190, 110, 0.95)' : 'rgba(130, 255, 180, 0.95)';
  context.setLineDash(fallback ? [6 * ratio, 4 * ratio] : []);
  for (const polygon of roi) {
    if (polygon.length < 2) continue;
    context.beginPath();
    polygon.forEach((point, index) => {
      const x = point.x * width;
      const y = point.y * height;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.stroke();
  }
}
