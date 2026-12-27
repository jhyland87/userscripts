import { el } from '@userscripts/lib/element';
import { rectsOverlap } from '@userscripts/lib/math';
import { countDiff, type DiffTotals } from './diff';
import { embeddedHeadSha, isSha } from './embedded';
import { fetchDiff } from './fetch-diff';
import { isNoise, patternsSignature } from './noise';
import { diffSpans, errorMessage, statTitle } from './render';
import { prBase } from './routes';
import { readStat, writeStat } from './stat-cache';

const STAT_ID = 'noise-free-diffstat';

// Progressively shorter [prefix, suffix] labels, for when the stat would overlap the tabs.
const LABELS: ReadonlyArray<readonly [string, string]> = [
  ['Code changes: ', ' \u00b7 All changes:'],
  ['Code: ', ' \u00b7 All:'],
  ['', ' /'],
];

/** The nodes shown between the label's prefix and suffix, per stat element. */
const bodies = new WeakMap<HTMLElement, Node[]>();
let statKey: string | undefined;

/**
 * The link to the PR's files tab ("files" on classic pages, "changes" on newer ones).
 * @param base - `/owner/repo/pull/N`.
 * @returns The tab link, if rendered.
 */
function filesTab(base: string): Element | undefined {
  return document.querySelector(`a[href="${base}/files"], a[href="${base}/changes"]`) ?? undefined;
}

/**
 * Re-label the header stat with the longest label that does not overlap the files tab.
 * @example
 * ```typescript
 * window.addEventListener('resize', fitStat);
 * ```
 */
export function fitStat(): void {
  const stat = document.getElementById(STAT_ID);
  const body = stat && bodies.get(stat);
  const base = prBase(location.pathname);
  if (!stat || !body || !base) return;
  const tab = filesTab(base);
  for (const [prefix, suffix] of LABELS) {
    stat.replaceChildren(prefix, ...body.map((node) => node.cloneNode(true)), suffix);
    if (!tab || !rectsOverlap(stat.getBoundingClientRect(), tab.getBoundingClientRect())) return;
  }
}

/**
 * Set the header stat's content and tooltip.
 * @param stat - The stat element.
 * @param body - Nodes to show between the label's prefix and suffix.
 * @param title - Tooltip text.
 */
function setStat(stat: HTMLElement, body: Node[], title: string): void {
  bodies.set(stat, body);
  stat.title = title;
  fitStat();
}

/**
 * Show a diff's code-only counts in the header stat.
 * @param stat - The stat element.
 * @param totals - The diff's totals.
 */
function renderStat(stat: HTMLElement, totals: DiffTotals): void {
  const [added, deleted] = diffSpans(totals.code);
  const body = added && deleted ? [added, document.createTextNode(' '), deleted] : [];
  setStat(stat, body, statTitle(totals));
}

/**
 * The PR's head commit: merge/review form inputs, the unfiltered classic files
 * tab, the React pages' embedded data, or the last commit linked in the timeline.
 * @param base - `/owner/repo/pull/N`.
 * @returns The SHA, or `''` when the page does not reveal it.
 */
function headSha(base: string): string {
  for (const name of ['head_sha', 'current_oid']) {
    const value = document.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value;
    if (isSha(value)) return value;
  }
  // Only the unfiltered files tab; commit and range views carry that commit instead.
  if (location.pathname === `${base}/files`) {
    const filesSha =
      document.querySelector<HTMLElement>('[data-commit]')?.dataset.commit ??
      document.querySelector<HTMLInputElement>('[name="comparison_end_oid"]')?.value;
    if (isSha(filesSha)) return filesSha;
  }
  const embedded = embeddedHeadSha();
  if (embedded) return embedded;
  let sha = '';
  const prefix = `${base}/commits/`;
  for (const link of document.querySelectorAll(`a[href^="${prefix}"]`)) {
    const linked = link.getAttribute('href')?.slice(prefix.length, prefix.length + 40);
    if (isSha(linked)) sha = linked;
  }
  return sha;
}

/**
 * Find the PR header's native diffstat. Classic pages give it an id, newer ones
 * a hashed class; some older tabs have neither, so fall back to the `+N` near
 * the files tab.
 * @param base - `/owner/repo/pull/N`.
 * @returns The diffstat element, if rendered.
 */
function findDiffstat(base: string): HTMLElement | undefined {
  const known =
    document.getElementById('diffstat') ??
    document.querySelector<HTMLElement>('[class*="diffStat"]');
  if (known) return known;
  let node = filesTab(base);
  for (let depth = 0; node && depth < 8; depth++) {
    const added = [...node.querySelectorAll('span')].find(
      (span) => !span.closest(`#${STAT_ID}`) && /^\+[\d,]+$/.test(span.textContent?.trim() ?? ''),
    );
    if (added) return added.parentElement ?? undefined;
    node = node.parentElement ?? undefined;
  }
  return undefined;
}

/**
 * Text that changes whenever the PR's diff does: the native stat plus the
 * commit count. Used as the freshness check when no head SHA is known.
 * @param base - `/owner/repo/pull/N`.
 * @param diffstat - The native diffstat element.
 * @returns The key.
 */
function nativeKey(base: string, diffstat: HTMLElement): string {
  const nativeText = [...diffstat.childNodes]
    .filter((node) => !(node instanceof HTMLElement && node.id === STAT_ID))
    .map((node) => node.textContent ?? '')
    .join('')
    .replace(/\s+/g, '');
  const commits =
    document.getElementById('commits_tab_counter')?.textContent ??
    document.querySelector(`a[href="${base}/commits"]`)?.textContent ??
    '';
  return `${nativeText}|${commits.replace(/\s+/g, '')}`;
}

/**
 * On pull request pages: put the code-only diffstat in front of the native one,
 * counting from the PR's `.diff` unless a fresh cached count exists.
 * @returns Resolves once the stat is up to date.
 */
export async function ensureCodeStat(): Promise<void> {
  const base = prBase(location.pathname);
  const diffstat = base && findDiffstat(base);
  if (!base || !diffstat) return;
  const key = nativeKey(base, diffstat);
  const sha = headSha(base);
  let stat = document.getElementById(STAT_ID);
  if (stat && !diffstat.contains(stat)) {
    stat.remove();
    stat = null;
  }
  const myKey = `${base}|${key}|${sha}`;
  if (myKey === statKey && stat) return;
  statKey = myKey;
  if (!stat) {
    stat = el('span', { id: STAT_ID, className: 'mr-1' });
    diffstat.prepend(stat);
  }

  // The head SHA decides freshness when both sides know it; otherwise the native key does.
  const patterns = patternsSignature();
  const cached = readStat(base);
  const fresh =
    cached?.patterns === patterns && (sha && cached.sha ? cached.sha === sha : cached.key === key);
  if (cached && fresh) {
    if (cached.key !== key || (sha && !cached.sha)) {
      writeStat(base, { ...cached, key, ...(sha && { sha }) });
    }
    renderStat(stat, cached.totals);
    return;
  }

  setStat(stat, [document.createTextNode('…')], 'Counting non-noise lines…');
  try {
    const { totals } = countDiff(await fetchDiff(base), isNoise);
    writeStat(base, { key, patterns, totals, ...(sha && { sha }) });
    if (statKey === myKey) renderStat(stat, totals);
  } catch (err) {
    if (statKey !== myKey) return;
    setStat(stat, [document.createTextNode('?')], `Failed to load diff: ${errorMessage(err)}`);
  }
}
