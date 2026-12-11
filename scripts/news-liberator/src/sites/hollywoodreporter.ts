import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'hollywoodreporter',
  matches: ['https://www.hollywoodreporter.com/*'],
  run: pianoPaywall,
};
