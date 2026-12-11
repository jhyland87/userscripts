# Changelog

All notable changes to Generic Utils. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.0] - 2026-11-22

### Added

- First packaged release, ported to TypeScript from `generic-utils.userscript.js`.
- Helpers are installed on the page's `window` (through `unsafeWindow`), so they work from the DevTools console under every userscript manager.
- `findCustomWindowEntries()`: like `findCustomWindowProps()`, but returns values too.

### Changed

- `findWindowProps` and `getCustomWindowProperties` are merged into `findCustomWindowProps`, which compares against a clean iframe window instead of a hard-coded list of ~1,250 Chrome globals. Both old names still work.

### Fixed

- `findProperty` with a `g`-flagged RegExp no longer skips keys.
- `findProperty` escapes quotes in bracket-notation paths.
- `getCustomWindowProperties` no longer throws when `document.body` is missing or a global's `toString` throws.
