# GitHub Clarity

Small enhancements that make GitHub's UI easier to read. Works on github.com and on GitHub
Enterprise (Cloud and Server).

So far it has one feature set, for diffs: it collapses "noise" files (tests, snapshots, lockfiles,
docs, generated API specs, tool configs) and shows a diffstat that counts only the remaining code.

Collapsing those files also makes a pull request faster to open: GitHub loads a pull request's
diffs progressively, and it does not have to load the diff of a file that is collapsed, so the
page spends its time on the code changes.

## Install

[github-clarity.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/github-clarity.user.js)

## Usage

| Page                                               | What the script does                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Pull request, **Files changed** tab                | Collapses noise files as they render.                                                                        |
| Any pull request tab                               | Puts `Code changes: +N −N` in front of the native diffstat. Hover it for the code / noise breakdown.         |
| Commit, a commit inside a pull request, compare    | Collapses noise files and adds a `Code changes` stat beside the native summary.                              |
| Pull request lists (`/pulls`, `/owner/repo/pulls`) | Shows all-changes and code-changes counts per row, and (optionally) adds change-size sorts to the Sort menu. |

Hotkeys, while file diffs are shown:

| Keys  | Mode                                    |
| ----- | --------------------------------------- |
| `⌥⇧N` | Collapse noise files only (the default) |
| `⌥⇧E` | Expand all files                        |
| `⌥⇧C` | Collapse all files                      |

The size sorts reorder only the pull requests on the current page, and the choice is kept in the
URL hash (`#noise-sort=code-desc`).

## Metadata

| Key        | Value                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------ |
| `@match`   | `https://github.com/*`, `https://*.ghe.com/*` (GitHub Enterprise Cloud)                    |
| `@include` | `/^https:\/\/github\.[^/]+\/.*$/` — Enterprise Server hosts named `github.<company>.<tld>` |
| `@connect` | `github.com`, `patch-diff.githubusercontent.com`                                           |
| `@run-at`  | `document-idle`                                                                            |

An Enterprise Server on a host that does not start with `github.` is not matched; add it under
**User includes** in the userscript manager's settings for this script.

| Grant                    | Why                                                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GM.getValue`            | Read the noise globs and the two list settings.                                                                                                            |
| `GM.setValue`            | Seed the noise globs and save the list settings.                                                                                                           |
| `GM.registerMenuCommand` | The menu commands below.                                                                                                                                   |
| `GM.addStyle`            | Styles for the pull request list stat.                                                                                                                     |
| `GM.addElement`          | Builds the stat elements.                                                                                                                                  |
| `GM.xmlHttpRequest`      | Only for the `.diff` fallback on github.com, which redirects a pull request's diff to `patch-diff.githubusercontent.com`, a host page scripts cannot read. |

## Settings and menu commands

| Menu command                                           | Default | Effect                                                                                                               |
| ------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------- |
| Collapse noise / Expand all files / Collapse all files | noise   | The collapse mode; lasts until the page is reloaded.                                                                 |
| Enable diffstats on PR lists                           | on      | Per-row stats on pull request lists.                                                                                 |
| Include diffstats in compact PR lists                  | on      | Also show the per-row stats in GitHub's compact list view, where they sit in front of GitHub's own columns.          |
| Enable change sorting on PR lists                      | on      | Adds Most/Fewest code changes and total changes to the Sort menu.                                                    |
| Text size on PR lists: Normal / Small                  | Normal  | Text size of the per-row stats; each click switches to the other size. GitHub's compact list view always uses Small. |
| Clear cached PR stats                                  | —       | Empties the stat cache for the current site and recounts the list rows on screen.                                    |

The three on/off list settings are stored as `listStatsDisabled`, `listStatsCompactDisabled` and
`listSizeSortDisabled`: absent or falsy means on, any truthy value turns the feature off.

On a pull request list, up to ten pull requests are counted at once. To change that, add a
number from 1 to 25 under `listConcurrency` in the script's storage and reload the page; GitHub
may throttle or refuse requests if it is set high.

The noise globs live in the script's storage under `noiseGlobs` (the manager's **Storage** tab)
and are read once per page load. They are case-insensitive [picomatch](https://github.com/micromatch/picomatch)
globs; one without a `/` matches the file name in any directory. When an update changes the
built-in defaults, new defaults are appended and dropped ones removed, while globs you added or
removed yourself are left alone.

Pull request line counts come from the per-file summary GitHub's own pages load
(`/pull/N/changes` requested as JSON). Where a host does not offer it, the script downloads the
pull request's `.diff` and counts that instead. Commit and compare pages always use the `.diff`.

Counted stats are cached in the site's `localStorage` (`noise-free-diffstat-cache`, 200 entries)
and reused until the pull request's head commit or the globs change.

## Console helpers

None.

## Development

```bash
pnpm test:pkg github-clarity           # build + tests
pnpm --filter github-clarity dev       # hot-reloading install
```

GitHub renders these pages in two ways, and both are supported: classic server-rendered pages
(`.file`, `.js-issue-row`; Enterprise Server and signed-out github.com) and React pages with
hashed class names (signed-in github.com). The DOM-facing modules (`files`, `pr-stat`, `pr-list`,
`list-sort`) have no unit tests, so check a change on real pages: a pull request's Conversation
and Files changed tabs, a commit, a compare range and a pull request list.

Known limitation: file names that git quotes in a diff (non-ASCII names) are counted as code.
