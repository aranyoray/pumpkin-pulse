/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { mountApp } from './main';

const gradient = { addColorStop: vi.fn() };
const context = new Proxy({}, {
  get: (_target, property) => {
    if (property === 'createRadialGradient' || property === 'createLinearGradient') return () => gradient;
    return vi.fn();
  },
  set: () => true,
});

vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = ((callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(performance.now()), 16)) as typeof window.requestAnimationFrame;
  window.cancelAnimationFrame = (handle) => window.clearTimeout(handle);
}

describe('fortune mock smoke test', () => {
  it('mounts with ?mock=1 and reaches a revealed fortune', async () => {
    vi.useFakeTimers();
    const root = document.createElement('main');
    document.body.append(root);
    const unmount = mountApp(root, '?mock=1&seed=4');
    try {
      await vi.advanceTimersByTimeAsync(10_000);
      expect(root.dataset.state).toBe('revealed');
      expect(root.querySelector('#simulated')?.hasAttribute('hidden')).toBe(false);
      expect(root.querySelector('#fortune')?.textContent).toContain('beats');
      expect(root.querySelector('#fortune')?.textContent).toContain('72');
      expect(root.querySelector('#reading')?.hasAttribute('hidden')).toBe(true);
    } finally {
      unmount();
      root.remove();
      vi.useRealTimers();
    }
  });
});
