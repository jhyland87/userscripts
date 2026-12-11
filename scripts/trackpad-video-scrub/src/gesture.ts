import { clamp } from '@userscripts/lib/math';
import { CONFIG } from './config';
import { showOverlay } from './overlay';
import { deltaXInPixels, findVideoAt, secondsPerPixelFor, seekRange } from './video';

/** A gesture classified as a scrub of one video. */
interface ScrubGesture {
  readonly mode: 'scrub';
  readonly video: HTMLVideoElement;
  readonly startTime: number;
  target: number;
  timer?: ReturnType<typeof setTimeout>;
}

/** A gesture left to the page (vertical scroll, or not over a video). */
interface PassGesture {
  readonly mode: 'pass';
  timer?: ReturnType<typeof setTimeout>;
}

type Gesture = ScrubGesture | PassGesture;

const state: { gesture?: Gesture; rafPending: boolean } = { rafPending: false };

/** Forget the current gesture; the next wheel event starts a new one. */
function endGesture(): void {
  delete state.gesture;
}

/**
 * Restart the idle timer that ends a gesture.
 * @param gesture - The live gesture.
 */
function touchGesture(gesture: Gesture): void {
  clearTimeout(gesture.timer);
  gesture.timer = setTimeout(endGesture, CONFIG.gestureIdleMs);
}

/** Apply the pending seek, at most once per animation frame. */
function applySeek(): void {
  state.rafPending = false;
  const { gesture } = state;
  if (gesture?.mode !== 'scrub') return;
  const { video, target } = gesture;
  if (Math.abs(video.currentTime - target) < 0.01) return;
  if (CONFIG.useFastSeek && typeof video.fastSeek === 'function') video.fastSeek(target);
  else video.currentTime = target;
}

/**
 * Classify a new gesture from its first wheel event: a mostly-horizontal swipe
 * over a usable video scrubs it; anything else passes through for its whole duration.
 * @param event - The first wheel event of the gesture.
 * @returns The new gesture, or `undefined` for an empty event.
 */
function startGesture(event: WheelEvent): Gesture | undefined {
  const ax = Math.abs(event.deltaX);
  const ay = Math.abs(event.deltaY);
  if (ax === 0 && ay === 0) return undefined;
  const video =
    ax > ay * CONFIG.horizontalRatio ? findVideoAt(event.clientX, event.clientY) : undefined;
  if (!video) return { mode: 'pass' };
  return { mode: 'scrub', video, target: video.currentTime, startTime: video.currentTime };
}

/**
 * Wheel handler: scrubs the video under the cursor on horizontal swipes.
 * @param event - The wheel event.
 * @example
 * ```typescript
 * window.addEventListener('wheel', onWheel, { capture: true, passive: false });
 * ```
 */
export function onWheel(event: WheelEvent): void {
  // Pinch-zoom arrives as wheel + ctrlKey; leave it alone.
  if (event.ctrlKey || event.metaKey) return;

  const gesture = state.gesture ?? startGesture(event);
  if (!gesture) return;
  state.gesture = gesture;
  touchGesture(gesture);
  if (gesture.mode !== 'scrub') return;

  // Swallow the event: stops page scrolling, the site's own wheel handlers,
  // and macOS's two-finger back/forward navigation.
  event.preventDefault();
  event.stopImmediatePropagation();

  const { video } = gesture;
  const direction = CONFIG.invert ? -1 : 1;
  const [start, end] = seekRange(video);
  gesture.target = clamp(
    gesture.target + deltaXInPixels(event) * secondsPerPixelFor(video, event) * direction,
    start,
    Math.max(start, end - 0.05),
  );
  showOverlay(video, gesture.target, gesture.startTime);

  if (state.rafPending) return;
  state.rafPending = true;
  requestAnimationFrame(applySeek);
}

/** Reset module state between tests. */
export function resetGestureState(): void {
  clearTimeout(state.gesture?.timer);
  delete state.gesture;
  state.rafPending = false;
}
