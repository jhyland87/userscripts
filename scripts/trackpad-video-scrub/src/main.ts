import { onWheel } from './gesture';

window.addEventListener('wheel', onWheel, { capture: true, passive: false });
