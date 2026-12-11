import { clamp } from '@userscripts/lib/math';
import { CONFIG } from './config';

/** Anything with `elementsFromPoint`: a Document or an open ShadowRoot. */
interface HitTestRoot {
  elementsFromPoint(x: number, y: number): Element[];
}

/**
 * The seekable `[start, end]` of a video, falling back to `[0, duration]`.
 * @param video - The video.
 * @returns Start and end, in seconds.
 * @example
 * ```typescript
 * seekRange(video); // [0, 5400]
 * ```
 */
export function seekRange(video: HTMLVideoElement): [number, number] {
  const ranges = video.seekable;
  if (ranges.length > 0) return [ranges.start(0), ranges.end(ranges.length - 1)];
  return [0, Number.isFinite(video.duration) ? video.duration : 0];
}

/**
 * Whether a video can be scrubbed: connected, has metadata, a non-empty seek
 * range, and is big enough to be the main player.
 * @param video - Candidate video.
 * @returns `true` when it should be scrubbed.
 */
export function isUsable(video: HTMLVideoElement): boolean {
  if (!video.isConnected || video.readyState < 1) return false;
  const [start, end] = seekRange(video);
  if (!(end > start)) return false;
  const rect = video.getBoundingClientRect();
  return rect.width >= CONFIG.minVideoWidth && rect.height >= CONFIG.minVideoHeight;
}

/**
 * Collect videos under a point, including ones covered by player overlays
 * (`elementsFromPoint` returns covered elements) and inside open shadow roots.
 * @param root - Where to hit-test.
 * @param x - Client X.
 * @param y - Client Y.
 * @param out - Collected videos, in hit order.
 * @param seen - Roots already visited.
 */
function collectVideosAtPoint(
  root: HitTestRoot,
  x: number,
  y: number,
  out: HTMLVideoElement[],
  seen: Set<HitTestRoot>,
): void {
  if (seen.has(root)) return;
  seen.add(root);
  for (const element of root.elementsFromPoint(x, y)) {
    if (element instanceof HTMLVideoElement) out.push(element);
    else if (element.shadowRoot) collectVideosAtPoint(element.shadowRoot, x, y, out, seen);
  }
}

/**
 * The usable video under the cursor. Falls back to the smallest usable video
 * whose box contains the point, for players that set `pointer-events: none`
 * on the `<video>` and so hide it from hit testing.
 * @param x - Client X.
 * @param y - Client Y.
 * @returns The video, or `undefined`.
 * @example
 * ```typescript
 * findVideoAt(event.clientX, event.clientY); // <video> or undefined
 * ```
 */
export function findVideoAt(x: number, y: number): HTMLVideoElement | undefined {
  const hits: HTMLVideoElement[] = [];
  collectVideosAtPoint(document, x, y, hits, new Set());
  const hit = hits.find(isUsable);
  if (hit) return hit;

  let best: HTMLVideoElement | undefined;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const video of document.querySelectorAll('video')) {
    if (!isUsable(video)) continue;
    const rect = video.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
    const area = rect.width * rect.height;
    if (area < bestArea) {
      best = video;
      bestArea = area;
    }
  }
  return best;
}

/**
 * Seconds to move per pixel of swipe for this video and event: faster for long
 * videos, slower while the fine modifier is held.
 * @param video - The video being scrubbed.
 * @param event - The wheel event.
 * @returns Seconds per pixel.
 */
export function secondsPerPixelFor(video: HTMLVideoElement, event: WheelEvent): number {
  let perPixel = CONFIG.secondsPerPixel;
  if (CONFIG.scaleWithDuration) {
    const [start, end] = seekRange(video);
    perPixel *= clamp(Math.sqrt((end - start) / 120), 1, CONFIG.maxDurationBoost);
  }
  if (event[CONFIG.fineModifier]) perPixel *= CONFIG.fineFactor;
  return perPixel;
}

/**
 * A wheel event's horizontal delta in pixels, whatever its `deltaMode`.
 * @param event - The wheel event.
 * @returns Pixels (lines count as 16px, pages as the window width).
 * @example
 * ```typescript
 * deltaXInPixels(new WheelEvent('wheel', { deltaX: 2, deltaMode: 1 })); // 32
 * ```
 */
export function deltaXInPixels(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaX * 16;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaX * window.innerWidth;
  return event.deltaX;
}
