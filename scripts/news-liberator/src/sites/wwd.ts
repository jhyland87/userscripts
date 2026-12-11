import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'wwd',
  matches: ['https://wwd.com/*'],
  run: pianoPaywall,
};
