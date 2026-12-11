import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'sportico',
  matches: ['https://www.sportico.com/*'],
  run: pianoPaywall,
};
