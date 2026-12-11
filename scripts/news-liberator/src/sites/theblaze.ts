import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'theblaze',
  matches: ['https://www.theblaze.com/*'],
  run: pianoPaywall,
};
