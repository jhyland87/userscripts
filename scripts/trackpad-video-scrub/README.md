# Trackpad Video Scrub

Two-finger horizontal trackpad swipe over any video scrubs it forward or back, like QuickTime on macOS. A small overlay shows the target time and how far you've moved.

**Install:** [trackpad-video-scrub.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/trackpad-video-scrub.user.js)

## Usage

- Swipe left/right with two fingers over a video to scrub. Vertical scrolling is untouched.
- Hold **Option/Alt** while swiping for fine scrubbing (5× slower).
- Long videos scrub faster, so a two-hour movie doesn't take forever to cross.
- Pinch-zoom (ctrl/⌘ + wheel) is ignored.

Works with videos under player overlays (YouTube, Vimeo…), inside open shadow roots, and in element fullscreen.

## Metadata

| Key        | Value                                                                           |
| ---------- | ------------------------------------------------------------------------------- |
| `@match`   | `*://*/*`                                                                       |
| `@exclude` | `*://netflix.com/*`, `*://*.netflix.com/*` (seeking directly breaks its player) |
| `@grant`   | `none`: the script needs no GM APIs, so it runs without the manager's sandbox   |
| `@run-at`  | `document-start`                                                                |

## Settings

Tunables live in [`src/config.ts`](src/config.ts) (speed, duration boost, fine modifier, direction, gesture timeout, minimum video size, `fastSeek`, overlay on/off). Edit and rebuild.

## Development

```bash
pnpm --filter trackpad-video-scrub test    # from the repo root
pnpm --filter trackpad-video-scrub build   # → dist/trackpad-video-scrub.user.js
pnpm dev                                    # inside this folder: hot-reloading dev install
```

## Original script

`legacy/trackpad-video-scrub.userscript.js` is the hand-written JavaScript this package was ported from, kept for
reference. It is not built or released; delete it once you no longer need it.
