/** Tunable behavior. Edit and rebuild to change it. */
export interface ScrubConfig {
  /** Base scrub speed: seconds moved per pixel of horizontal scroll. */
  readonly secondsPerPixel: number;
  /** Speed up long videos: multiplier = clamp(sqrt(duration / 120), 1, maxDurationBoost). */
  readonly scaleWithDuration: boolean;
  readonly maxDurationBoost: number;
  /** Hold this modifier while swiping for fine scrubbing. */
  readonly fineModifier: 'altKey' | 'shiftKey';
  readonly fineFactor: number;
  /** Flip the direction if swiping feels backwards. */
  readonly invert: boolean;
  /** `|dx|` must beat `|dy| * horizontalRatio` for a gesture to count as a scrub. */
  readonly horizontalRatio: number;
  /** A gesture ends after this many ms without wheel events (momentum included). */
  readonly gestureIdleMs: number;
  /** Ignore small videos (hover previews, thumbnails, carousel ads). */
  readonly minVideoWidth: number;
  readonly minVideoHeight: number;
  /** `fastSeek` jumps to keyframes: snappier but less precise (Safari/Firefox only). */
  readonly useFastSeek: boolean;
  readonly showOverlay: boolean;
}

export const CONFIG: ScrubConfig = {
  secondsPerPixel: 0.05,
  scaleWithDuration: true,
  maxDurationBoost: 6,
  fineModifier: 'altKey',
  fineFactor: 0.2,
  invert: false,
  horizontalRatio: 1.2,
  gestureIdleMs: 180,
  minVideoWidth: 200,
  minVideoHeight: 120,
  useFastSeek: false,
  showOverlay: true,
};
