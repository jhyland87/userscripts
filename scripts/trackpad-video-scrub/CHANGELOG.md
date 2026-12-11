# Changelog

All notable changes to Trackpad Video Scrub. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.1] - 2026-12-11

### Fixed

- Keeps the original script's `@namespace`, so installing this build replaces an existing
  copy of the standalone script instead of adding a second one.

## [1.0.0] - 2026-11-22

### Changed

- Rewritten in TypeScript and moved into the userscripts monorepo. Behavior is unchanged.
- Netflix is now excluded with `@exclude` instead of a runtime hostname check.
