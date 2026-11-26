export interface GateState {
  value: number | null;
  aboveSince: number | null;
  belowSince: number | null;
}

export const initialGate = (): GateState => ({ value: null, aboveSince: null, belowSince: null });

export function updateGate(
  state: GateState,
  quality: number,
  bpm: number | null,
  t: number,
): GateState {
  if (state.value === null) {
    if (quality >= 0.6 && bpm !== null) {
      const aboveSince = state.aboveSince ?? t;
      if (t - aboveSince >= 3) return { value: bpm, aboveSince, belowSince: null };
      return { ...state, aboveSince, belowSince: null };
    }
    return { value: null, aboveSince: null, belowSince: null };
  }

  if (quality < 0.4 || bpm === null) {
    const belowSince = state.belowSince ?? t;
    if (t - belowSince >= 2) return { value: null, aboveSince: null, belowSince: null };
    return { ...state, value: bpm, belowSince };
  }

  return { value: bpm, aboveSince: state.aboveSince, belowSince: null };
}
