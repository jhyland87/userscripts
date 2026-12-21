# Changelog

All notable changes to `@userscripts/tools`. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `pnpm ai:sync` / `pnpm ai:check`: generate Claude Code rules from `.cursor/rules/` and Cursor
  subagents from `.claude/agents/`, and fail CI when the copies drift.
- `pnpm release` updates the Version column of the root README's script table. A test fails when
  a script is missing from that table or shows a version other than its released one.

### Changed

- Builds no longer minify CSS imported with `?inline`, so stylesheets stay readable in the
  built scripts like the rest of the code.

### Fixed

- Tests that need an iframe's window work again on happy-dom 21, which no longer loads iframe
  pages unless asked to.

## [0.1.0] - 2026-11-22

### Added

- Initial version.
