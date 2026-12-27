import { el } from '@userscripts/lib/element';
import { sha256Hex } from '@userscripts/lib/hash';
import { countDiff, type DiffTotals } from './diff';
import { fetchDiff } from './fetch-diff';
import { isNoise, patternsSignature } from './noise';
import { diffSpans, errorMessage, statTitle } from './render';
import { diffPagePath, hasFileDiffs, isImmutableDiff } from './routes';
import { settings } from './settings';
import { readStat, writeStat } from './stat-cache';

// React file headers: "DiffFileHeader-module__diff-file-header--<hash>" on older
// builds, "diff-file-header__<hash>" on newer ones.
const REACT_HEADER = '[class*="diff-file-header"]';
// Native stats that are not the page-level summary line.
const NOT_SUMMARY = `${REACT_HEADER}, [class*="diffStat"], script, style`;
const COMMIT_STAT_ID = 'noise-free-commit-diffstat';

/** What is known about the commit or compare diff being viewed. */
interface DiffPageData {
  /** The diff path the data belongs to. */
  readonly path: string;
  readonly totals?: DiffTotals;
  /** SHA-256 of each noise file's path, as used in `#diff-<digest>` anchors. */
  readonly noise?: Set<string>;
  readonly error?: string;
}

let pageData: DiffPageData | undefined;
let loadingPath: string | undefined;

/**
 * Expand or collapse a file to match the current mode.
 * @param toggle - Sets the file's expanded state.
 * @param fileIsNoise - Whether the file is noise.
 * @param force - Also expand non-noise files (after a mode change).
 */
function applyTo(toggle: (expanded: boolean) => void, fileIsNoise: boolean, force: boolean): void {
  if (settings.mode === 'expand') toggle(true);
  else if (settings.mode === 'collapse') toggle(false);
  else if (fileIsNoise) toggle(false);
  else if (force) toggle(true);
}

/**
 * Apply the mode to classic (server-rendered) file diffs.
 * @param force - Re-apply to files that were already handled.
 */
function applyClassic(force: boolean): void {
  for (const file of document.querySelectorAll<HTMLElement>('.file')) {
    if (file.dataset.noiseChecked && !force) continue;
    const path =
      file.querySelector('.file-header')?.getAttribute('data-path') ??
      file.querySelector('.file-info a[title]')?.getAttribute('title');
    // Header not rendered yet; retry on the next mutation.
    if (!path) continue;
    file.dataset.noiseChecked = '1';
    const toggle = (expanded: boolean): void => {
      file
        .querySelector<HTMLElement>(
          `.file-header button.js-details-target[aria-expanded="${String(!expanded)}"]`,
        )
        ?.click();
    };
    applyTo(toggle, isNoise(path), force);
  }
}

/**
 * Apply the mode to React file diffs. On commit and compare pages the noise
 * decision uses path digests from the fetched diff, so it waits for that.
 * @param force - Re-apply to files that were already handled.
 */
function applyReact(force: boolean): void {
  const diffPath = diffPagePath(location.pathname);
  if (diffPath && pageData?.path !== diffPath) return;
  const noise = diffPath ? pageData?.noise : undefined;
  const scope = diffPath ?? location.pathname;
  for (const header of document.querySelectorAll<HTMLElement>(REACT_HEADER)) {
    if (header.parentElement?.closest(REACT_HEADER)) continue;
    // The h3 wraps the path in U+200E marks.
    const name =
      header
        .querySelector('h3')
        ?.textContent?.replace(/\u200e/g, '')
        .trim() ?? '';
    const href = header.querySelector('a[href^="#diff-"]')?.getAttribute('href') ?? '';
    const digest = /^#diff-([0-9a-f]{64})$/.exec(href)?.[1];
    // Header not rendered yet.
    if (!name && !digest) continue;
    // Headers can be reused across pages, so the marker records what was handled.
    const marker = `${scope}|${digest ?? name}`;
    if (header.dataset.noiseChecked === marker && !force) continue;
    header.dataset.noiseChecked = marker;
    const toggle = (expanded: boolean): void => {
      // The chevron points down when expanded, right when collapsed.
      const icon = expanded ? 'octicon-chevron-right' : 'octicon-chevron-down';
      header.querySelector<HTMLElement>(`button:has(> .${icon})`)?.click();
    };
    applyTo(toggle, digest && noise ? noise.has(digest) : isNoise(name), force);
  }
}

/**
 * Collapse or expand the page's file diffs to match the current mode.
 * @param force - Re-apply to files that were already handled (after a mode change).
 */
export function applyMode(force = false): void {
  if (!hasFileDiffs(location.pathname)) return;
  applyClassic(force);
  applyReact(force);
}

/**
 * Load a commit or compare diff's totals and noise-file digests.
 * @param path - The diff path.
 * @returns The page data.
 */
async function loadDiffPage(path: string): Promise<DiffPageData> {
  // Immutable diffs stay cached until the patterns change.
  const cacheable = isImmutableDiff(path);
  const cached = cacheable ? readStat(path) : undefined;
  let totals: DiffTotals;
  let paths: readonly string[];
  if (cached?.patterns === patternsSignature() && cached.paths) {
    ({ totals, paths } = { totals: cached.totals, paths: cached.paths });
  } else {
    const summary = countDiff(await fetchDiff(path), isNoise);
    ({ totals, paths } = summary);
    if (cacheable) writeStat(path, { patterns: patternsSignature(), totals, paths: [...paths] });
  }
  const digests = await Promise.all(paths.filter(isNoise).map(sha256Hex));
  return { path, totals, noise: new Set(digests) };
}

/**
 * Find where the page states its overall line counts.
 * @returns The first laid-out "lines changed" text outside file headers, if any.
 */
function findLinesChanged(): Text | undefined {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text) || !/lines changed/i.test(node.data)) continue;
    const parent = node.parentElement;
    if (!parent || parent.closest(NOT_SUMMARY)) continue;
    // Screen-reader duplicates that are display:none have no layout boxes.
    if (parent.getClientRects().length > 0) return node;
  }
  return undefined;
}

/**
 * Add the "Code changes" stat beside the page's native diff summary.
 * @param data - The loaded page data.
 */
function renderCommitStat(data: DiffPageData): void {
  if (document.getElementById(COMMIT_STAT_ID)) return;
  const text = findLinesChanged();
  // Newer pages only say "lines changed" to screen readers, inside the visible
  // +N −N group; the stat goes in front of that group.
  const group = text?.parentElement?.closest('.sr-only')?.parentElement;
  // Classic compare pages show "N changed files with X additions…" instead.
  const anchor = text ?? document.querySelector('.toc-diff-stats')?.lastElementChild;
  if (!group && !anchor) return;
  const stat = el('span', {
    id: COMMIT_STAT_ID,
    className: group ? 'f6 mr-2' : 'ml-1',
    dataset: { path: data.path },
    title: data.totals
      ? statTitle(data.totals)
      : `Failed to load diff: ${data.error ?? 'unknown error'}`,
  });
  const counts = data.totals ? diffSpans(data.totals.code) : [];
  const [added, deleted] = counts;
  const body = added && deleted ? [added, ' ', deleted] : ['?'];
  if (group) {
    // The summary row spreads its children apart; keep the stat by the native one.
    stat.style.marginLeft = 'auto';
    stat.append('Code changes: ', ...body, ' \u00b7');
    group.before(stat);
  } else {
    stat.append('\u00b7 Code changes: ', ...body);
    anchor?.after(stat);
  }
}

/**
 * On commit, PR-commit and compare pages: load the diff once, then show the
 * code-only stat and collapse the noise files.
 * @returns Resolves once the page is up to date.
 */
export async function ensureDiffPage(): Promise<void> {
  const path = diffPagePath(location.pathname);
  if (!path) return;
  // Client-side navigation reuses the header, so drop another diff's stat.
  const stale = document.getElementById(COMMIT_STAT_ID);
  if (stale && stale.dataset.path !== path) stale.remove();
  if (pageData?.path !== path) {
    if (loadingPath === path) return;
    loadingPath = path;
    let data: DiffPageData;
    try {
      data = await loadDiffPage(path);
    } catch (err) {
      data = { path, error: errorMessage(err) };
    }
    if (loadingPath !== path) return;
    pageData = data;
    loadingPath = undefined;
  }
  if (pageData.path !== diffPagePath(location.pathname)) return;
  renderCommitStat(pageData);
  applyMode();
}
