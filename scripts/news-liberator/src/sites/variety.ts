import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'variety',
  matches: ['https://variety.com/*'],
  run: pianoPaywall,
};
