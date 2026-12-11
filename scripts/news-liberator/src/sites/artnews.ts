import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'artnews',
  matches: ['https://www.artnews.com/*'],
  run: pianoPaywall,
};
