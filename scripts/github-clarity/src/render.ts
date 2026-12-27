import { el } from '@userscripts/lib/element';
import type { DiffCount, DiffTotals } from './diff';

// Old and new Primer class names, so the colors work on every GitHub version.
const ADDED_CLASS = 'color-fg-success fgColor-success text-green';
const DELETED_CLASS = 'color-fg-danger fgColor-danger text-red';

/**
 * Format a count with thousands separators.
 * @param count - The number.
 * @returns The localized string.
 * @example
 * ```typescript
 * formatCount(12345); // '12,345' (en-US)
 * ```
 */
export function formatCount(count: number): string {
  return count.toLocaleString();
}

/**
 * The green `+N` and red `−N` pair GitHub shows for a diff.
 * @param count - Additions and deletions.
 * @returns Two spans, additions first.
 * @example
 * ```typescript
 * diffSpans({ add: 21, del: 17 }); // [<span>+21</span>, <span>−17</span>]
 * ```
 */
export function diffSpans(count: Pick<DiffCount, 'add' | 'del'>): HTMLElement[] {
  return [
    el('span', { className: ADDED_CLASS, text: `+${formatCount(count.add)}` }),
    el('span', { className: DELETED_CLASS, text: `\u2212${formatCount(count.del)}` }),
  ];
}

/**
 * Tooltip text breaking a diff down into code and noise.
 * @param totals - The diff's totals.
 * @returns Two lines: code, then noise.
 * @example
 * ```typescript
 * statTitle(totals); // 'Code: 2 files, +21 −17\nNoise: 1 files, +3 −0'
 * ```
 */
export function statTitle(totals: DiffTotals): string {
  const line = (label: string, count: DiffCount): string =>
    `${label}: ${count.files} files, +${formatCount(count.add)} \u2212${formatCount(count.del)}`;
  return `${line('Code', totals.code)}\n${line('Noise', totals.noise)}`;
}

/**
 * The message of a caught value.
 * @param error - Whatever was thrown.
 * @returns Its message, or its string form.
 * @example
 * ```typescript
 * errorMessage(new Error('HTTP 404')); // 'HTTP 404'
 * ```
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
