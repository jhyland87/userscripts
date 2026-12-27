# Changelog

All notable changes to GitHub Clarity. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.2] - 2026-12-27

### Added

- "Clear cached PR stats" menu command, which empties the stat cache for the current site and
  recounts the pull request list rows on screen.

### Changed

- Pull request stats load much faster on github.com: line counts now come from GitHub's own
  per-file summary instead of downloading each pull request's whole diff, and up to ten pull
  requests load at once (set `listConcurrency` in the script's storage, 1 to 25, to change it). The diff is still used where that summary is not available (for example
  on GitHub Enterprise Server).
- When the diff is used on github.com, only the first pull request per page load makes the request
  that GitHub's content security policy blocks; the rest go straight to `GM.xmlHttpRequest`.

## [1.0.1] - 2026-12-27

### Changed

- Diffstats in GitHub's compact pull request list view and the change-size sorts in the Sort menu
  are now on by default. Turn either off from the userscript menu.
- The three on/off list settings are now stored as `listStatsDisabled`, `listStatsCompactDisabled`
  and `listSizeSortDisabled` (no value means on, a truthy value means off), so a choice saved by
  1.0.0 is not carried over.

## [1.0.0] - 2026-12-27

### Added

- Initial release.
