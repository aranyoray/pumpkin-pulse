import { checkWellnessCopy } from '@seance/pulse-core';

export const FORTUNES = {
  low: [
    'The ember burns slowly, and the room leans in to listen.',
    'A quiet drum calls the patient spirits closer.',
    'The glass holds a still pool; something ancient dreams below.',
    'Slow footsteps cross the veil, unhurried and sure.',
    'The candle bows, but its little flame keeps faith.',
    'A deep bell sounds beyond the hills of sleep.',
  ],
  steady: [
    'The spirits gather round a bright and even flame.',
    'Your inner drum keeps a traveller’s faithful time.',
    'A silver thread winds through the mist, smooth and sure.',
    'The crystal clears: a lantern sways on a quiet road.',
    'Every beat knocks softly on the door of wonder.',
    'The old stars nod; your rhythm walks beside them.',
  ],
  brisk: [
    'The spirits are stirred; their slippers skim the floor.',
    'A swift raven writes a bright line across the dark.',
    'Your heart beats a lively tattoo on the castle gate.',
    'The mist spins faster, delighted by your spark.',
    'A thousand tiny bells answer your quickening drum.',
    'The crystal sees a dancer leaping through the fog.',
  ],
  quick: [
    'The spirits whirl; the chandelier remembers every step.',
    'A comet crosses your sky with its tail alight.',
    'Your heart runs laughing down a torchlit hall.',
    'The crystal hums with a bright and busy thunder.',
    'A bright spark skips from star to star.',
    'The night is wide awake and so is your inner drum.',
  ],
  fierce: [
    'The spirits are dancing on the tables now.',
    'A wild drum rolls beyond the last blue hill.',
    'Your heart has loosed a flock of firebirds.',
    'The crystal rings like a bell in a bright storm.',
    'Every beat strikes a spark from the dark.',
    'A bright stampede of stars answers your call.',
  ],
} as const;

export type FortuneBand = keyof typeof FORTUNES;
export const ALL_FORTUNES = Object.values(FORTUNES).flat();

export function fortuneBand(bpm: number): FortuneBand {
  if (bpm < 60) return 'low';
  if (bpm <= 75) return 'steady';
  if (bpm <= 90) return 'brisk';
  if (bpm <= 110) return 'quick';
  return 'fierce';
}

const hash = (text: string): number => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
};

/** Same seed and band always produce the same line. */
export function fortuneFor(bpm: number, seed = 2026): string {
  const band = fortuneBand(bpm);
  const lines = FORTUNES[band];
  return lines[hash(`${seed}:${band}`) % lines.length];
}

export const fortuneCopyIsClean = (): boolean =>
  ALL_FORTUNES.every((line) => checkWellnessCopy(line).length === 0);
