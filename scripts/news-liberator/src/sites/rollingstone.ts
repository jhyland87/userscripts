import { pianoPaywall } from '../piano';
import type { Site } from '../types';

export const site: Site = {
  name: 'rollingstone',
  matches: ['https://www.rollingstone.com/*'],
  run: pianoPaywall,
};
