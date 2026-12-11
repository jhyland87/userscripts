# Google → Claude answer panel

Removes Google's Gemini AI Overview and puts a Claude answer at the top of the results instead.
A plain search is sent to Google's "Web" tab (`udm=14`), which has no AI Overview, and the query
is answered by Claude through your claude.ai login or an Anthropic API key.

![The Claude answer panel above Google's results for "what is Avogadro's constant"](assets/claude-panel.png)

**Install:** [google-claude-panel.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/google-claude-panel.user.js)

The `@name` and `@namespace` match the earlier standalone script, so installing this replaces it
and keeps its settings.

## Usage

- Search on `www.google.com` as usual. When the search is a question, the panel appears above the
  results with "Thinking…", then the answer (turn on **Answer every search** to get it every time). Images, News, Videos and the other tabs are left alone.
- Long answers are clipped; **View more…** expands them.
- **Continue in Claude ↗** opens claude.ai with the query (or the actual chat, when history is kept).
- Next to it, in the same faint text, are the model that answered and how many tokens the answer
  used (hover for the input/output split). The Anthropic API always reports both. With the claude.ai
  login they appear only when claude.ai's response includes them.
- The faint version number at the bottom right is the installed script version; it opens this README.
- Answers are cached per tab, so going back and forward doesn't ask again.

### Where the answer comes from

| Mode                      | When              | Notes                                                                                                                                                                                                                                    |
| ------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| claude.ai login (default) | No API key is set | Uses claude.ai's own web API with your signed-in session, and counts against your plan's usage. Each search creates a chat, which is deleted afterwards unless you keep history. This API is undocumented and can change without notice. |
| Anthropic API             | An API key is set | Calls `api.anthropic.com` and is billed to the key. Uses the newest Sonnet unless you set a model ID.                                                                                                                                    |

## Metadata

| Key        | Value                                                                             |
| ---------- | --------------------------------------------------------------------------------- |
| `@match`   | `https://www.google.com/search*`                                                  |
| `@run-at`  | `document-start`, so the `udm=14` redirect happens before Google renders anything |
| `@connect` | `claude.ai`, `api.anthropic.com`                                                  |

| `@grant`                 | Why                                                                          |
| ------------------------ | ---------------------------------------------------------------------------- |
| `GM.xmlHttpRequest`      | Cross-origin requests to claude.ai (with your cookies) and the Anthropic API |
| `GM.getValue`            | Read settings and the cached organization / model                            |
| `GM.setValue`            | Save them                                                                    |
| `GM.registerMenuCommand` | The menu entries below                                                       |
| `GM.addStyle`            | The panel's stylesheet                                                       |
| `GM.info`                | The version shown in the panel footer                                        |
| `GM.addElement`          | Build the panel without `innerHTML`, which Google's Trusted Types can block  |

## Settings and menu commands

All settings are in the userscript manager's menu, and each one reloads the page.

| Menu entry                                  | Shown when        | What it does                                                                                                                                                                                     |
| ------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Anthropic API key: set / not set**        | Always            | Set a key to use the API; clear it to go back to the claude.ai login                                                                                                                             |
| **Answer every search, not just questions** | Always            | OFF (default) asks Claude only when the query ends with `?` or starts with a question word (how, what, is, can, …); other searches get no panel and use no Claude usage. ON answers every search |
| **Keep searches in claude.ai history**      | No API key is set | ON keeps each search as a chat; OFF (default) deletes it after answering                                                                                                                         |
| **API model**                               | An API key is set | A model ID, or blank for the newest Sonnet                                                                                                                                                       |

The API key is kept in the userscript manager's storage, in plain text.

## Console helpers

None.

## Development

```bash
pnpm --filter google-claude-panel test    # from the repo root
pnpm --filter google-claude-panel build   # → dist/google-claude-panel.user.js
pnpm dev                                   # inside this folder: hot-reloading dev install
```

```
src/
  main.ts            Entry point: redirect, or load settings and show the panel
  config.ts          URLs, limits, storage keys, the prompt
  search.ts          udm=14 redirect and query extraction
  settings.ts        Stored settings and menu commands
  http.ts            GM.xmlHttpRequest wrapper and ClaudeError
  anthropic-api.ts   API-key mode: model lookup and Messages request
  claude-session.ts  Login mode: organization lookup, chat, event-stream parsing
  answer.ts          Picks the mode; per-tab answer cache
  markdown.ts        Markdown → DOM nodes
  usage.ts           Token usage: reading it from responses and formatting it
  panel.ts           Panel element, error messages, "View more…"
  panel.css          The panel's stylesheet (imported with ?inline, added by GM.addStyle)
```

Tests mock `gmRequest`, so nothing reaches claude.ai or the API. They don't prove Google's DOM
(`#center_col`, `#res`) or claude.ai's web API still look the same; try a build on a real search.
