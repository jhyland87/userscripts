# Reddit Profile Rehydrator

Shows a redditor's hidden posts and comments on their profile page, restored from the PullPush and Arctic Shift archives.

**Install:** [reddit-profile-rehydrator.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/reddit-profile-rehydrator.user.js)

## What it does

Reddit lets an account hide its posts and comments from its profile page. Those items are still
public in the subreddits they were made in, and the [PullPush](https://pullpush.io) and
[Arctic Shift](https://github.com/ArthurHeitmann/arctic_shift) archives keep copies. On a
profile's **Overview**, **Posts** and **Comments** tabs this script asks the archives for the
account's history and adds whatever Reddit itself isn't showing:

- An item is only restored when the profile doesn't already show it (matched by Reddit id). If
  Reddit later loads the same item, the restored copy is removed.
- Restored items are placed by date between Reddit's own. Items older than everything Reddit has
  loaded wait until Reddit has no more of its own, then are added at the end 25 at a time as you
  scroll, fetching older archive pages (100 items each) only when needed.
- Each restored item carries a **Restored** badge naming the archive it came from, and shows the
  score and comment count from when it was archived.
- Image and gallery posts are checked before they are shown: Reddit is asked for the status of
  the smallest copy of each image, and when that is gone (a 404, which Reddit serves with an "it
  was probably deleted" picture) the image's other sizes are not tried. A gallery shows only the
  images that still exist.

Arctic Shift is asked first; PullPush is used when it fails or knows nothing about the account. PullPush often times out on 100-item pages, so a failed request is repeated once for 25 items.

## Usage

Open `https://www.reddit.com/user/<name>/` (or its Posts / Comments tab) on the current Reddit
design. Restored items appear in the feed with a **Restored** badge; keep scrolling to load older
ones. A line at the end of the feed says when the archives are still loading, are exhausted, or
could not be reached.

Limits: old.reddit.com is not supported. Bodies are shown as plain text with working links, not
as fully rendered markdown. The archives lag behind Reddit and miss some items, and scores are
the ones recorded when the item was archived.

## Metadata

| Key        | Value                                                                                                                                                                                                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@match`   | `https://www.reddit.com/*`: Reddit is a single-page app, so the script runs on every page and profiles are opened without a reload                                                                                                                                                                    |
| `@grant`   | `GM.xmlHttpRequest`: fetches the archives and checks image status (cross-origin); `GM.getValue`, `GM.setValue`, `GM.deleteValue`, `GM.listValues`: cache and settings storage; `GM.registerMenuCommand`: settings menu; `GM.addStyle`: styles for restored items; `GM.addElement`: adds page elements |
| `@connect` | `api.pullpush.io`, `arctic-shift.photon-reddit.com`: the two archive APIs; `redd.it`: checking whether a post's images still exist                                                                                                                                                                    |
| `@run-at`  | `document-idle`                                                                                                                                                                                                                                                                                       |

## Settings and menu commands

All settings are in the userscript manager's menu. Choosing one flips it and reloads the page.

| Menu command                     | Default | What it does                                                                                             |
| -------------------------------- | ------- | -------------------------------------------------------------------------------------------------------- |
| Restore hidden posts             | ON      | Restore posts on the Overview and Posts tabs                                                             |
| Restore hidden comments          | ON      | Restore comments on the Overview and Comments tabs                                                       |
| Cache archive responses          | ON      | Keep each archive page for 30 minutes (in the script's own storage) so revisiting a profile asks nothing |
| Skip posts whose images are gone | OFF     | Leave out image and gallery posts when none of their images still load (otherwise they show a notice)    |
| Clear cached archive responses   | —       | Delete every cached archive page now                                                                     |

## Console helpers

None.

## Development

```bash
pnpm --filter reddit-profile-rehydrator test   # from the repo root
pnpm --filter reddit-profile-rehydrator build  # → dist/reddit-profile-rehydrator.user.js
pnpm dev                                        # inside this folder: hot-reloading dev install
```
