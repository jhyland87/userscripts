/**
 * Clamp `value` into the inclusive range `[min, max]`.
 * @category Utilities
 * @group Math
 * @param value - The number to clamp.
 * @param min - Lower bound.
 * @param max - Upper bound.
 * @returns `value`, limited to the range.
 * @example
 * ```typescript
 * clamp(12, 0, 10); // 10
 * clamp(-1, 0, 10); // 0
 * ```
 * @source
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Format a number of seconds as `m:ss`, or `h:mm:ss` once it reaches an hour.
 * Rounds to the nearest second; negative and non-finite input formats as `0:00`.
 * @category Utilities
 * @group Formatters
 * @param totalSeconds - Duration in seconds.
 * @returns The formatted duration.
 * @example
 * ```typescript
 * formatDuration(83);   // '1:23'
 * formatDuration(3723); // '1:02:03'
 * ```
 * @source
 */
export function formatDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.round(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = String(safe % 60).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  return `${minutes}:${seconds}`;
}

/** The edges of a box, as in `DOMRect`. */
export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * Whether two boxes overlap. Boxes that only share an edge do not.
 * @category Utilities
 * @group Math
 * @param a - First box, e.g. from `getBoundingClientRect()`.
 * @param b - Second box.
 * @returns `true` when the boxes share any area.
 * @example
 * ```typescript
 * const a = { left: 0, right: 10, top: 0, bottom: 10 };
 * rectsOverlap(a, { left: 5, right: 15, top: 5, bottom: 15 }); // true
 * rectsOverlap(a, { left: 10, right: 20, top: 0, bottom: 10 }); // false
 * ```
 * @source
 */
export function rectsOverlap(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
