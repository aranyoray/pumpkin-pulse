import { describe, expect, it, vi } from 'vitest';
import { createMockEngine } from './mock';

describe('mock engine', () => {
  it('emits the same bpm, quality, signal and beat API without a camera', async () => {
    const engine = createMockEngine({ bpm: 72, quality: 0.9, seed: 3 });
    const bpm = vi.fn();
    const quality = vi.fn();
    const signal = vi.fn();
    const beat = vi.fn();
    engine.on('bpm', bpm);
    engine.on('quality', quality);
    engine.on('signal', signal);
    engine.on('beat', beat);
    await engine.start();
    await new Promise((resolve) => setTimeout(resolve, 300));
    engine.stop();
    expect(bpm).toHaveBeenCalledWith({ bpm: 72, confidence: 0.9 });
    expect(quality).toHaveBeenCalled();
    expect(signal).toHaveBeenCalled();
    expect(beat).toHaveBeenCalled();
    const calls = bpm.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(bpm.mock.calls.length).toBe(calls);
  });
});
