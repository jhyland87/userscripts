# WebRTC Logger

Logs every WebRTC peer connection a page opens — who created it, the session descriptions, ICE candidates, the remote endpoint, and each data-channel message — to the DevTools console. WebRTC data channels run over DTLS/UDP and never appear in the Network tab, which is why card skimmers have started using them to pull payloads and ship stolen data out unnoticed.

**Install:** [webrtc-logger.user.js](https://github.com/jhyland87/userscripts/releases/latest/download/webrtc-logger.user.js)

## Usage

Install it, open DevTools → Console, and load the page. Filter the console on `WebRTC Logger`. Each connection gets a `[pc#N]` prefix:

| Line                                             | Meaning                                                                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `RTCPeerConnection created`                      | Page URL, the constructor's configuration (ICE servers) and the call stack of the creating code |
| `local description` / `remote description`       | The SDP plus a summary: media lines, addresses, candidates, ICE ufrag, DTLS fingerprint         |
| `remote endpoint 203.0.113.7:3479/udp (host)`    | An address the page told the browser to connect to (from remote SDP or `addIceCandidate`)       |
| `connected to …`                                 | The endpoint the browser actually connected to, read from `getStats()`                          |
| `data channel "label" created (local \| remote)` | A channel opened by the page or by the peer                                                     |
| `⬆ … sent N bytes` / `⬇ … received N bytes`      | One data-channel message, with a preview of the first 500 characters                            |
| `state: …`, `local ICE candidate`, `closed`      | Connection lifecycle                                                                            |

The important lines (creation, remote endpoints, channels, outgoing data) are warnings, so they stand out and survive the console's "Warnings" filter. A page with no WebRTC logs nothing.

### Limits

- This is a logger, not a blocker: connections still go through.
- It only sees what happens in page JavaScript. Media (audio/video) packets aren't logged, only the signalling around them.
- A script that knows it is being watched can evade it — for example by taking `RTCPeerConnection` from a frame the logger never reached, or by running inside a worker. Same-origin iframes read through `contentWindow` / `contentDocument` are covered; `window.frames[n]` and workers are not.
- Greasemonkey always sandboxes scripts, so the hooks don't reach the page there. Use Tampermonkey or Violentmonkey.
- Chrome's `chrome://webrtc-internals` shows the same connections from the browser's side and can't be evaded by page script; use it to double-check.

## Metadata

| Key       | Value                                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------- |
| `@match`  | `*://*/*` (every frame, so cross-origin iframes are covered by their own copy)                                          |
| `@grant`  | `none`: no GM APIs, so the script runs in the page's own context, which is what lets it wrap the page's WebRTC objects  |
| `@run-at` | `document-start`, so the hooks are in place before any page script can save a reference to the real `RTCPeerConnection` |

## Settings and menu commands

None. The preview length is `MAX_PREVIEW` in [`src/payload.ts`](src/payload.ts); edit and rebuild.

## Console helpers

| Helper                       | What it does                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `webrtcLogger.summary()`     | Table of every connection since page load: state, connected endpoint, remote endpoints, channels, bytes |
| `webrtcLogger.connections()` | The raw records, including each connection's creating call stack                                        |

## Development

```bash
pnpm --filter webrtc-logger test    # from the repo root
pnpm --filter webrtc-logger build   # → dist/webrtc-logger.user.js
pnpm dev                            # inside this folder: hot-reloading dev install
```
