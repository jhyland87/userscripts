import { isRecord } from '@userscripts/lib/guards';

/** Added and deleted lines, and how many files they are in. */
export interface DiffCount {
  add: number;
  del: number;
  files: number;
}

/** A diff's line counts, split into real code and noise files. */
export interface DiffTotals {
  readonly code: DiffCount;
  readonly noise: DiffCount;
}

/** What {@link countDiff} reads from a unified diff. */
export interface DiffSummary {
  readonly totals: DiffTotals;
  /** Every changed file's path, in diff order. */
  readonly paths: string[];
}

/** One of GitHub's five diffstat squares. */
export type SquareKind = 'add' | 'del' | 'neutral';

/**
 * Type guard for one side of cached totals.
 * @param value - Any parsed value.
 * @returns `true` when `value` has numeric `add`, `del` and `files`.
 */
function isDiffCount(value: unknown): value is DiffCount {
  return (
    isRecord(value) &&
    typeof value.add === 'number' &&
    typeof value.del === 'number' &&
    typeof value.files === 'number'
  );
}

/**
 * Type guard for cached totals.
 * @param value - Any parsed value.
 * @returns `true` when `value` has valid `code` and `noise` counts.
 * @example
 * ```typescript
 * isDiffTotals({ code: { add: 1, del: 0, files: 1 }, noise: { add: 0, del: 0, files: 0 } }); // true
 * isDiffTotals({ code: {} }); // false
 * ```
 */
export function isDiffTotals(value: unknown): value is DiffTotals {
  return isRecord(value) && isDiffCount(value.code) && isDiffCount(value.noise);
}

/**
 * Count added and deleted lines in a unified diff, split by whether each file
 * is noise.
 * @param text - The `.diff` text.
 * @param isNoise - Decides whether a file path is noise.
 * @returns The totals and the changed paths.
 * @example
 * ```typescript
 * const diff = 'diff --git a/a.md b/a.md\n@@ -1 +1 @@\n-old\n+new\n';
 * countDiff(diff, (path) => path.endsWith('.md'));
 * // { totals: { code: { add: 0, del: 0, files: 0 }, noise: { add: 1, del: 1, files: 1 } },
 * //   paths: ['a.md'] }
 * ```
 */
export function countDiff(text: string, isNoise: (path: string) => boolean): DiffSummary {
  const totals: DiffTotals = {
    code: { add: 0, del: 0, files: 0 },
    noise: { add: 0, del: 0, files: 0 },
  };
  const paths: string[] = [];
  let bucket: DiffCount | undefined;
  let inHunk = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const path = / b\/(.*)$/.exec(line)?.[1] ?? '';
      paths.push(path);
      bucket = isNoise(path) ? totals.noise : totals.code;
      bucket.files++;
      inHunk = false;
    } else if (line.startsWith('@@')) {
      inHunk = true;
    } else if (inHunk && bucket) {
      if (line.startsWith('+')) bucket.add++;
      else if (line.startsWith('-')) bucket.del++;
    }
  }
  return { totals, paths };
}

/**
 * Lines changed, for sorting.
 * @param totals - A diff's totals.
 * @param field - `'code'` for code only, `'all'` to include noise.
 * @returns Additions plus deletions.
 * @example
 * ```typescript
 * const totals = { code: { add: 2, del: 1, files: 1 }, noise: { add: 5, del: 0, files: 1 } };
 * changeSize(totals, 'code'); // 3
 * changeSize(totals, 'all'); // 8
 * ```
 */
export function changeSize(totals: DiffTotals, field: string): number {
  const { code, noise } = totals;
  return code.add + code.del + (field === 'all' ? noise.add + noise.del : 0);
}

/**
 * The five squares GitHub draws beside a diffstat, scaled the same way.
 * @param count - Additions and deletions.
 * @returns Five kinds: additions first, then deletions, then neutral filler.
 * @example
 * ```typescript
 * diffSquares({ add: 2, del: 1, files: 1 }); // ['add', 'add', 'del', 'neutral', 'neutral']
 * diffSquares({ add: 90, del: 10, files: 3 }); // ['add', 'add', 'add', 'add', 'neutral']
 * ```
 */
export function diffSquares(count: Pick<DiffCount, 'add' | 'del'>): SquareKind[] {
  const total = 5;
  const changed = count.add + count.del;
  const scale = changed > total ? total / changed : 1;
  const green = Math.floor(count.add * scale);
  const red = Math.floor(count.del * scale);
  return [
    ...Array<SquareKind>(green).fill('add'),
    ...Array<SquareKind>(red).fill('del'),
    ...Array<SquareKind>(total - green - red).fill('neutral'),
  ];
}
