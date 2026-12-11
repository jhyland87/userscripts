# Changelog

All notable changes to Google → Claude answer panel. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [2.2.1] - 2026-12-11

### Added

- The panel footer shows the installed script version in faint text at the bottom right. Clicking
  it opens the script's README.

## [2.2.0] - 2026-12-11

### Changed

- Rewritten in TypeScript and moved into the userscripts monorepo. The `@name` and `@namespace`
  are unchanged, so installing this build replaces the standalone script and keeps its settings.
- Uses the promise-based `GM.*` APIs instead of `GM_*`, so your userscript manager will ask you
  to approve the new grants once.
- Error messages point to "the userscript manager's menu" instead of naming Tampermonkey.
