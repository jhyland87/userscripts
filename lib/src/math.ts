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
