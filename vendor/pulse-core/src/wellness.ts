export const WELLNESS_NOTICE = 'Wellness only. Not a medical device.';

export const BANNED_WELLNESS_TERMS = [
  'healthy',
  'unhealthy',
  'normal',
  'abnormal',
  'risk',
  'diagnosis',
  'condition',
  'disease',
  'doctor',
  'tachycardia',
  'bradycardia',
  'arrhythmia',
  'afib',
] as const;

/** Return each configured banned term that occurs as a whole word, case-insensitively. */
export function checkWellnessCopy(text: string): string[] {
  const words = new Set(text.toLowerCase().match(/[a-z]+/g) ?? []);
  return BANNED_WELLNESS_TERMS.filter((term) => words.has(term));
}
