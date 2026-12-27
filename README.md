# Userscripts

TypeScript userscripts for [Tampermonkey](https://www.tampermonkey.net/),
[Violentmonkey](https://violentmonkey.github.io/) and Greasemonkey, built from one monorepo.

## Install

Click a link with a userscript manager installed. Each link always points at the latest release,
and installed scripts auto-update from it — but only when that script actually changed.

| Script                                                                                                                           | Version | What it does                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Amazon Wishlist Search](https://github.com/jhyland87/userscripts/releases/latest/download/amazon-wishlist-search.user.js)       | 0.7.2   | Adds a search box to Amazon's "Add to List" wishlist popover. [More](scripts/amazon-wishlist-search/README.md)                                              |
| [Generic Utils](https://github.com/jhyland87/userscripts/releases/latest/download/generic-utils.user.js)                         | 1.0.0   | `findProperty()` and `findCustomWindowProps()` in the DevTools console on every page. [More](scripts/generic-utils/README.md)                               |
| [GitHub Clarity](https://github.com/jhyland87/userscripts/releases/latest/download/github-clarity.user.js)                       | 1.0.1   | Makes GitHub easier to read: collapses noise files in diffs and shows a code-only diffstat. [More](scripts/github-clarity/README.md)                        |
| [Google → Claude answer panel](https://github.com/jhyland87/userscripts/releases/latest/download/google-claude-panel.user.js)    | 2.2.3   | Removes Google's AI Overview and shows a Claude answer above the results. [More](scripts/google-claude-panel/README.md)                                     |
| [News Liberator](https://github.com/jhyland87/userscripts/releases/latest/download/news-liberator.user.js)                       | 1.0.0   | Removes paywalls and clutter from a set of news sites. [More](scripts/news-liberator/README.md)                                                             |
| [Reddit Profile Rehydrator](https://github.com/jhyland87/userscripts/releases/latest/download/reddit-profile-rehydrator.user.js) | 1.0.1   | Shows a redditor's hidden posts and comments on their profile, restored from PullPush and Arctic Shift. [More](scripts/reddit-profile-rehydrator/README.md) |
| [Trackpad Video Scrub](https://github.com/jhyland87/userscripts/releases/latest/download/trackpad-video-scrub.user.js)           | 1.0.1   | Two-finger horizontal swipe over a video scrubs it, like QuickTime. [More](scripts/trackpad-video-scrub/README.md)                                          |
| [WebRTC Logger](https://github.com/jhyland87/userscripts/releases/latest/download/webrtc-logger.user.js)                         | 1.0.0   | Logs WebRTC peer connections, SDP, ICE candidates and data-channel traffic to the console. [More](scripts/webrtc-logger/README.md)                          |

The versions are the latest released ones; `pnpm release` updates this column.

## How the repo works

- **pnpm workspaces.** Each script is a package in `scripts/<name>/`. `lib/` holds shared
  helpers and `tools/` the build and release tooling. There's no Nx or Turborepo: builds take
  seconds, and `pnpm --filter` covers running one package or all of them.
- **Build:** Vite and [vite-plugin-monkey](https://github.com/lisonge/vite-plugin-monkey) bundle
  each script and the lib code it imports into one readable `<name>.user.js`.
  `tools/define-userscript.ts` fills in the metadata every script shares (version, namespace,
  update URLs).
- **Release:** `pnpm release` hashes every build with its `@version` line removed and compares it
  against `release-manifest.json`.
  - It bumps the version of each script whose output changed, and only those.
  - It then moves each changed script's `[Unreleased]` changelog entries under the new version,
    updates the versions in the table above, commits, and tags `release-YYYY.MM.DD`.
  - Pushing the tag publishes a GitHub Release with **every** script attached. Unchanged scripts
    are byte-identical and keep their version, so they don't auto-update.

## Develop

```bash
corepack enable && pnpm install
pnpm test                        # build + test every package
pnpm test:pkg news-liberator     # one package (lib, tools, or a script folder)
pnpm build                       # all scripts → dist/*.user.js
pnpm build:pkg generic-utils     # one script → scripts/generic-utils/dist/
pnpm type-check && pnpm lint
pnpm release --dry               # what the next release would bump
```

Inside a script folder, `pnpm test`, `pnpm build` and `pnpm dev` (hot-reloading install over
HTTPS) work on just that script.

Conventions live in [AGENTS.md](AGENTS.md) and [STYLEGUIDE.md](STYLEGUIDE.md). Use
`/add-userscript` to scaffold a new script.

## License

MIT
