import { formatDuration } from '@userscripts/lib/math';
import { CONFIG } from './config';
import { seekRange } from './video';

const HIDE_AFTER_MS = 700;

const state: { overlay?: HTMLDivElement; hideTimer?: ReturnType<typeof setTimeout> } = {};

/**
 * The time indicator, created on first use.
 * @returns The overlay element.
 */
function getOverlay(): HTMLDivElement {
  if (state.overlay) return state.overlay;
  const overlay = document.createElement('div');
  Object.assign(overlay.style, {
    position: 'fixed',
    zIndex: '2147483647',
    pointerEvents: 'none',
    padding: '6px 12px',
    borderRadius: '8px',
    background: 'rgba(0, 0, 0, 0.72)',
    color: '#fff',
    font: '600 15px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    transform: 'translate(-50%, -50%)',
    transition: 'opacity 150ms',
    opacity: '0',
  });
  state.overlay = overlay;
  return overlay;
}

/**
 * The overlay text, e.g. `⏩ 1:23 / 45:00  (+0:10)`.
 * @param target - Where the scrub will land, in seconds.
 * @param end - End of the seekable range.
 * @param startTime - Where the gesture started.
 * @returns The label.
 * @example
 * ```typescript
 * overlayText(83, 2700, 73); // '⏩ 1:23 / 45:00  (+0:10)'
 * ```
 */
export function overlayText(target: number, end: number, startTime: number): string {
  const diff = target - startTime;
  const sign = diff >= 0 ? '+' : '−';
  const arrow = diff >= 0 ? '⏩' : '⏪';
  return `${arrow} ${formatDuration(target)} / ${formatDuration(end)}  (${sign}${formatDuration(Math.abs(diff))})`;
}

/**
 * Show the target time near the bottom of the video, fading out shortly after
 * the last update. Renders inside the fullscreen element when one is active.
 * @param video - The video being scrubbed.
 * @param target - Target time in seconds.
 * @param startTime - Time when the gesture began.
 */
export function showOverlay(video: HTMLVideoElement, target: number, startTime: number): void {
  if (!CONFIG.showOverlay) return;
  const host = document.fullscreenElement ?? document.body;
  if (!host) return;
  const overlay = getOverlay();
  if (overlay.parentNode !== host) host.appendChild(overlay);

  const [, end] = seekRange(video);
  overlay.textContent = overlayText(target, end, startTime);
  const rect = video.getBoundingClientRect();
  overlay.style.left = `${rect.left + rect.width / 2}px`;
  overlay.style.top = `${rect.top + rect.height * 0.85}px`;
  overlay.style.opacity = '1';

  clearTimeout(state.hideTimer);
  state.hideTimer = setTimeout(() => {
    overlay.style.opacity = '0';
  }, HIDE_AFTER_MS);
}
