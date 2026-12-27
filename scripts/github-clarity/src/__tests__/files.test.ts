import { sha256Hex } from '@userscripts/lib/hash';
import { resetGm } from '@userscripts/lib/testing/gm-stub';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mode } from '../settings';
import { DIFF, resetPage, setPath, SHA, settle, stubFetch } from './helpers';

const STAT_ID = 'noise-free-commit-diffstat';
const COMMIT = `/o/r/commit/${SHA}`;

async function load(mode: Mode = 'noise') {
  const files = await import('../files');
  const { settings } = await import('../settings');
  settings.mode = mode;
  return { ...files, settings };
}

const classicFile = (path: string | undefined, expanded = true): string =>
  `<div class="file"><div class="file-header"${path ? ` data-path="${path}"` : ''}>` +
  `<div class="file-info"><button class="btn-octicon js-details-target" aria-expanded="${expanded}">` +
  `</button></div></div></div>`;

/** Render classic file diffs whose toggle buttons flip `aria-expanded`. */
function classicPage(...files: string[]) {
  document.body.innerHTML = files.join('');
  const buttons = [...document.querySelectorAll('button')];
  const clicks = vi.fn();
  for (const button of buttons) {
    button.addEventListener('click', () => {
      clicks();
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!expanded));
    });
  }
  const state = (): boolean[] => buttons.map((b) => b.getAttribute('aria-expanded') === 'true');
  return { state, clicks, buttons };
}

async function reactFile(
  path: string,
  headerClass = 'diff-file-header__CV6GPS',
  expanded = true,
): Promise<string> {
  const digest = await sha256Hex(path);
  const chevron = expanded ? 'down' : 'right';
  return (
    `<div id="diff-${digest}" class="diffTargetable__x"><div class="${headerClass}">` +
    `<div class="d-flex flex-shrink-0"><button><svg class="octicon octicon-chevron-${chevron}"></svg>` +
    `</button></div><div class="file-path-section__Z"><h3 class="file-name__8">` +
    `<a class="Link--primary" href="#diff-${digest}">\u200e${path}\u200e</a></h3></div></div></div>`
  );
}

/** Make each React chevron button swap its icon when clicked. */
function wireChevrons(): () => boolean[] {
  const buttons = [...document.querySelectorAll('button')];
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const svg = button.querySelector('svg');
      svg?.classList.toggle('octicon-chevron-down');
      svg?.classList.toggle('octicon-chevron-right');
    });
  }
  return () => buttons.map((b) => b.querySelector('.octicon-chevron-down') !== null);
}

const SUMMARY =
  `<div class="commitFilesChangedContainer__p"><div><p class="text-bold mb-0">3 files changed</p></div>` +
  `<div class="d-flex flex-items-center gap-1" id="group">` +
  `<span class="f6 fgColor-success text-bold">+21</span>` +
  `<span class="f6 fgColor-danger text-bold">-17</span>` +
  `<span class="sr-only">Lines changed: 21 additions &amp; 17 deletions</span></div></div>`;

/** Give every element a layout box, which happy-dom never does. */
const laidOut = (): void => {
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
};

const stats = () => document.querySelectorAll<HTMLElement>(`#${STAT_ID}`);

beforeEach(() => {
  resetGm();
  vi.resetModules();
  resetPage('/o/r/pull/12/files');
  stubFetch();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('applyMode on classic diffs', () => {
  it('collapses only noise files', async () => {
    const page = classicPage(classicFile('src/a.ts'), classicFile('README.md'));
    const { applyMode } = await load();
    applyMode();
    expect(page.state()).toEqual([true, false]);
  });

  it('reads the path from the title link when there is no data-path', async () => {
    const page = classicPage(
      `<div class="file"><div class="file-header"><div class="file-info">` +
        `<button class="js-details-target" aria-expanded="true"></button><a title="README.md"></a>` +
        `</div></div></div>`,
    );
    const { applyMode } = await load();
    applyMode();
    expect(page.state()).toEqual([false]);
  });

  it('retries a file whose header has no path yet', async () => {
    const page = classicPage(classicFile(undefined));
    const { applyMode } = await load();
    applyMode();
    expect(page.state()).toEqual([true]);
    document.querySelector('.file-header')?.setAttribute('data-path', 'README.md');
    applyMode();
    expect(page.state()).toEqual([false]);
  });

  it('leaves handled files alone without force', async () => {
    const page = classicPage(classicFile('README.md'));
    const { applyMode } = await load();
    applyMode();
    page.buttons[0]?.click(); // the user re-opens it
    applyMode();
    expect(page.state()).toEqual([true]);
    expect(page.clicks).toHaveBeenCalledTimes(2);
  });

  it.each<[Mode, boolean, boolean[]]>([
    ['noise', false, [false, false]],
    ['noise', true, [true, false]],
    ['collapse', true, [false, false]],
    ['expand', true, [true, true]],
    ['expand', false, [true, true]],
    ['collapse', false, [false, false]],
  ])('mode %s, force %s', async (mode, force, expected) => {
    // Code file starts collapsed, noise file expanded.
    const page = classicPage(classicFile('src/a.ts', false), classicFile('README.md'));
    const { applyMode } = await load(mode);
    applyMode(force);
    expect(page.state()).toEqual(expected);
  });

  it('follows a mode change when forced', async () => {
    const page = classicPage(classicFile('src/a.ts'), classicFile('README.md'));
    const { applyMode, settings } = await load();
    applyMode();
    const seen: boolean[][] = [];
    for (const mode of ['collapse', 'expand', 'noise'] as const) {
      settings.mode = mode;
      applyMode(true);
      seen.push(page.state());
    }
    expect(seen).toEqual([
      [false, false],
      [true, true],
      [true, false],
    ]);
  });

  it('does nothing on a page without file diffs', async () => {
    setPath('/o/r/pulls');
    const page = classicPage(classicFile('README.md'));
    const { applyMode } = await load('collapse');
    applyMode(true);
    expect(page.clicks).not.toHaveBeenCalled();
  });
});

describe('applyMode on React diffs', () => {
  beforeEach(() => {
    setPath('/o/r/pull/12/changes');
  });

  it.each(['diff-file-header__CV6GPS', 'DiffFileHeader-module__diff-file-header--abc'])(
    'decides by the file name for %s',
    async (headerClass) => {
      document.body.innerHTML =
        (await reactFile('src/a.ts', headerClass)) + (await reactFile('README.md', headerClass));
      const state = wireChevrons();
      const { applyMode } = await load();
      applyMode();
      expect(state()).toEqual([true, false]);
    },
  );

  it('expands collapsed code files when forced', async () => {
    document.body.innerHTML = await reactFile('src/a.ts', undefined, false);
    const state = wireChevrons();
    const { applyMode } = await load();
    applyMode();
    expect(state()).toEqual([false]);
    applyMode(true);
    expect(state()).toEqual([true]);
  });

  it('handles a nested match only once', async () => {
    document.body.innerHTML = await reactFile('README.md');
    const inner = document.querySelector<HTMLElement>('.d-flex')!;
    inner.classList.add('diff-file-header__inner');
    const state = wireChevrons();
    const { applyMode } = await load('collapse');
    applyMode();
    expect(state()).toEqual([false]);
    expect(inner.dataset.noiseChecked).toBeUndefined();
  });

  it('skips a header that has not rendered, then handles a reused one again', async () => {
    document.body.innerHTML = '<div class="diff-file-header__x"><h3></h3></div>';
    const header = document.body.firstElementChild as HTMLElement;
    const { applyMode } = await load();
    applyMode();
    expect(header.dataset.noiseChecked).toBeUndefined();
    header.querySelector('h3')!.textContent = 'src/a.ts';
    applyMode();
    expect(header.dataset.noiseChecked).toBe('/o/r/pull/12/changes|src/a.ts');
    header.querySelector('h3')!.textContent = 'README.md';
    applyMode();
    expect(header.dataset.noiseChecked).toBe('/o/r/pull/12/changes|README.md');
  });
});

describe('ensureDiffPage', () => {
  beforeEach(() => {
    setPath(COMMIT);
    laidOut();
  });

  it('waits for the diff, then collapses noise and adds the code stat', async () => {
    document.body.innerHTML =
      SUMMARY + (await reactFile('src/a.ts')) + (await reactFile('README.md'));
    const state = wireChevrons();
    const { applyMode, ensureDiffPage } = await load();
    applyMode();
    expect(state()).toEqual([true, true]);

    await ensureDiffPage();

    expect(state()).toEqual([true, false]);
    const [stat] = stats();
    expect(stat?.textContent).toBe('Code changes: +2 \u22121 \u00b7');
    expect(stat?.title).toBe('Code: 1 files, +2 \u22121\nNoise: 1 files, +1 \u22121');
    expect(stat?.nextElementSibling?.id).toBe('group');
    expect(stat?.style.marginLeft).toBe('auto');
  });

  it('decides by the digest rather than the displayed name', async () => {
    document.body.innerHTML = await reactFile('README.md');
    document.querySelector('a')!.textContent = 'renamed.ts';
    const state = wireChevrons();
    const { ensureDiffPage } = await load();
    await ensureDiffPage();
    expect(state()).toEqual([false]);
  });

  it('does not fetch or add a stat twice', async () => {
    const fetchMock = stubFetch();
    document.body.innerHTML = SUMMARY;
    const { ensureDiffPage } = await load();
    await Promise.all([ensureDiffPage(), ensureDiffPage()]);
    await ensureDiffPage();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(stats()).toHaveLength(1);
  });

  it.each([
    [COMMIT, 1],
    [`/o/r/compare/${SHA}...${'b'.repeat(40)}`, 1],
    ['/o/r/compare/main...dev', 2],
  ])('loading %s twice fetches %i time(s)', async (path, fetches) => {
    setPath(path);
    const fetchMock = stubFetch();
    document.body.innerHTML = SUMMARY;
    await (await load()).ensureDiffPage();
    vi.resetModules();
    document.body.innerHTML = SUMMARY;
    await (await load()).ensureDiffPage();
    expect(fetchMock).toHaveBeenCalledTimes(fetches);
    expect(stats()[0]?.textContent).toContain('+2 \u22121');
  });

  it.each(['not json', JSON.stringify({ [COMMIT]: { patterns: 5, totals: 'x' } })])(
    'refetches when the cache holds %j',
    async (stored) => {
      localStorage.setItem('noise-free-diffstat-cache', stored);
      const fetchMock = stubFetch();
      document.body.innerHTML = SUMMARY;
      await (await load()).ensureDiffPage();
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  it('shows a failed load', async () => {
    stubFetch(() => new Response('', { status: 404 }));
    document.body.innerHTML = SUMMARY + (await reactFile('README.md'));
    const state = wireChevrons();
    const { ensureDiffPage } = await load();
    await ensureDiffPage();
    expect(stats()[0]?.textContent).toBe('Code changes: ? \u00b7');
    expect(stats()[0]?.title).toBe('Failed to load diff: HTTP 404');
    // Without digests the file name still decides.
    expect(state()).toEqual([false]);
  });

  it.each(['commits', 'changes'])('fetches the commit diff for a PR %s URL', async (segment) => {
    setPath(`/o/r/pull/12/${segment}/${SHA}`);
    const fetchMock = stubFetch();
    const { ensureDiffPage } = await load();
    await ensureDiffPage();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${COMMIT}.diff`);
  });

  it('does nothing off diff pages', async () => {
    setPath('/o/r/pull/12/files');
    const fetchMock = stubFetch();
    await (await load()).ensureDiffPage();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('puts the stat after the classic compare summary', async () => {
    setPath('/o/r/compare/main...dev');
    document.body.innerHTML =
      '<div class="toc-diff-stats"><span>x</span><strong>3 changed files</strong></div>';
    await (await load()).ensureDiffPage();
    const stat = document.querySelector('.toc-diff-stats')?.lastElementChild;
    expect(stat?.id).toBe(STAT_ID);
    expect(stat?.textContent).toBe('\u00b7 Code changes: +2 \u22121');
    expect(stat?.className).toBe('ml-1');
  });

  it('puts the stat after visible "lines changed" text', async () => {
    document.body.innerHTML = '<p id="p">24 lines changed</p>';
    await (await load()).ensureDiffPage();
    expect(document.querySelector('#p')?.textContent).toBe(
      '24 lines changed\u00b7 Code changes: +2 \u22121',
    );
  });

  it.each([
    ['there is no summary', '<p>nothing here</p>'],
    ['the text is in a file header', '<div class="diff-file-header__a"><p>lines changed</p></div>'],
    ['the text is in a native diffstat', '<div class="diffStat__a"><p>lines changed</p></div>'],
  ])('adds no stat when %s', async (_name, html) => {
    document.body.innerHTML = html;
    await (await load()).ensureDiffPage();
    expect(stats()).toHaveLength(0);
  });

  it('adds no stat for text without a layout box', async () => {
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([] as unknown as DOMRectList);
    document.body.innerHTML = SUMMARY;
    await (await load()).ensureDiffPage();
    expect(stats()).toHaveLength(0);
  });

  it("replaces another diff's stat after navigating", async () => {
    document.body.innerHTML = SUMMARY;
    const { ensureDiffPage } = await load();
    await ensureDiffPage();
    const next = `/o/r/commit/${'c'.repeat(40)}`;
    setPath(next);
    await ensureDiffPage();
    expect(stats()).toHaveLength(1);
    expect(stats()[0]?.dataset.path).toBe(next);
  });

  it('discards a load that finishes after navigating to another diff', async () => {
    const next = `/o/r/commit/${'c'.repeat(40)}`;
    stubFetch((url) => new Response(url.startsWith(COMMIT) ? DIFF : ''));
    document.body.innerHTML = SUMMARY;
    const { ensureDiffPage } = await load();
    const first = ensureDiffPage();
    setPath(next);
    await Promise.all([first, ensureDiffPage()]);
    await settle();
    expect(stats()).toHaveLength(1);
    expect(stats()[0]?.textContent).toBe('Code changes: +0 \u22120 \u00b7');
  });

  it('adds nothing when the page changed while loading', async () => {
    document.body.innerHTML = SUMMARY;
    const { ensureDiffPage } = await load();
    const pending = ensureDiffPage();
    setPath('/o/r/pulls');
    await pending;
    expect(stats()).toHaveLength(0);
  });
});
