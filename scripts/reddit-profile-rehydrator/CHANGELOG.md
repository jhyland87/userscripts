# Changelog

All notable changes to Reddit Profile Rehydrator. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.1] - 2026-12-21

### Fixed

- Deleted images are now recognised. Reddit answers them with an "it was probably deleted"
  picture, which used to count as a working image, so those posts showed the placeholder and
  "Skip posts whose images are gone" had no effect on them. The script now asks Reddit's image
  host (`redd.it`, a new `@connect`) for each image's status; your userscript manager may ask
  you to allow that host.

## [1.0.0] - 2026-12-21

### Added

- First release: restores a redditor's hidden posts and comments on their profile from the PullPush and Arctic Shift archives.
