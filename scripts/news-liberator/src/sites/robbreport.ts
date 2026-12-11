import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'robbreport',
  matches: ['https://robbreport.com/*'],
  run: pianoPaywall,
};
