import { WELLNESS_NOTICE } from '@seance/pulse-core';

export const UI_STRINGS = {
  title: 'Pumpkin Pulse',
  subtitle: 'The glass listens for your pulse',
  start: 'Begin the reading',
  starting: 'Waking the camera…',
  captureLive: 'Camera live',
  captureLocked: 'Palm / face captured',
  captureFallback: 'Centre capture',
  captureError: 'Centre fallback',
  captureOff: 'Camera off',
  retry: 'Try the camera again',
  summoning: 'Offer your palm to the glass…',
  clouded: 'The vision is gathering…',
  moreLight: 'The spirits need more light',
  holdStill: 'Hold still, mortal',
  wholePalm: 'Show me your whole palm',
  clearing: 'The mist is parting…',
  reading: 'The glass has found your rhythm',
  beats: 'beats',
  webcam: 'webcam',
  waiting: 'Waiting for a clean signal',
  approx: 'approx.',
  askAgain: 'Ask again',
  simulated: 'SIMULATED',
  proof: 'Proof mode',
  debug: 'Signal debug',
  wellness: WELLNESS_NOTICE,
  cameraError: 'The camera is unavailable. Check permission and use localhost or HTTPS.',
} as const;

export const ALL_UI_STRINGS = Object.values(UI_STRINGS);
