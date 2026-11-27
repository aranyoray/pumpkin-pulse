import type { PulseEngine, PulseEvents } from './types';

export function createEmitter() {
  const listeners = new Map<keyof PulseEvents, Set<(value: never) => void>>();
  return {
    on<K extends keyof PulseEvents>(event: K, listener: (value: PulseEvents[K]) => void): () => void {
      const set = listeners.get(event) ?? new Set();
      set.add(listener as (value: never) => void);
      listeners.set(event, set);
      return () => set.delete(listener as (value: never) => void);
    },
    emit<K extends keyof PulseEvents>(event: K, value: PulseEvents[K]): void {
      for (const listener of listeners.get(event) ?? []) {
        (listener as (eventValue: PulseEvents[K]) => void)(value);
      }
    },
  };
}

export type EngineEmitter = ReturnType<typeof createEmitter>;
export type EngineControls = Pick<PulseEngine, 'on'>;
