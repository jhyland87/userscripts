// ==UserScript==
// @name         Trackpad Video Scrub
// @namespace    https://github.com/justin/trackpad-video-scrub
// @version      1.0.0
// @description  Two-finger horizontal trackpad swipe over any video to scrub forward/back, like QuickTime on macOS.
// @match        *://*/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------
  const CONFIG = {
    // Base scrub speed: seconds moved per pixel of horizontal scroll.
    secondsPerPixel: 0.05,
    // Speed up for long videos so a 2h movie doesn't take forever to cross.
    // Multiplier = clamp(sqrt(duration / 120), 1, maxDurationBoost).
    scaleWithDuration: true,
    maxDurationBoost: 6,
    // Hold Option/Alt while swiping for fine scrubbing.
    fineModifier: "altKey",
    fineFactor: 0.2,
    // Flip direction if swiping feels backwards to you.
    invert: false,
    // |dx| must beat |dy| * this ratio for a gesture to count as a scrub.
    // Once a gesture is classified (scrub or normal scroll) it stays that way.
    horizontalRatio: 1.2,
    // A gesture ends after this many ms without wheel events (incl. momentum).
    gestureIdleMs: 180,
    // Ignore small videos (hover previews, thumbnails, ads in carousels).
    minVideoWidth: 200,
    minVideoHeight: 120,
    // fastSeek jumps to keyframes: snappier, less precise (Safari/Firefox only).
    useFastSeek: false,
    showOverlay: true,
    // Sites where setting currentTime directly breaks playback.
    excludeHosts: [/(^|\.)netflix\.com$/],
  };

  if (CONFIG.excludeHosts.some((re) => re.test(location.hostname))) return;

  // ---------------------------------------------------------------------------
  // Finding the video under the cursor
  // ---------------------------------------------------------------------------
  function isUsable(v) {
    if (!v || v.tagName !== "VIDEO" || !v.isConnected) return false;
    if (v.readyState < 1) return false; // no metadata yet
    const [start, end] = seekRange(v);
    if (!(end > start)) return false;
    const r = v.getBoundingClientRect();
    return r.width >= CONFIG.minVideoWidth && r.height >= CONFIG.minVideoHeight;
  }

  // elementsFromPoint returns covered elements too, so this finds videos
  // sitting under player overlays (YouTube, Vimeo, etc.). It also walks into
  // open shadow roots for players built as web components.
  function collectVideosAtPoint(root, x, y, out, seen) {
    if (seen.has(root) || typeof root.elementsFromPoint !== "function") return;
    seen.add(root);
    for (const el of root.elementsFromPoint(x, y)) {
      if (el.tagName === "VIDEO") out.push(el);
      else if (el.shadowRoot) collectVideosAtPoint(el.shadowRoot, x, y, out, seen);
    }
  }

  function findVideoAt(x, y) {
    const hits = [];
    collectVideosAtPoint(document, x, y, hits, new Set());
    const hit = hits.find(isUsable);
    if (hit) return hit;

    // Fallback: some players put pointer-events:none on the <video>, which
    // hides it from hit testing. Pick the smallest usable video whose box
    // contains the cursor.
    let best = null;
    let bestArea = Infinity;
    for (const v of document.querySelectorAll("video")) {
      if (!isUsable(v)) continue;
      const r = v.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const area = r.width * r.height;
      if (area < bestArea) {
        best = v;
        bestArea = area;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Seeking helpers
  // ---------------------------------------------------------------------------
  function seekRange(v) {
    const s = v.seekable;
    if (s && s.length) return [s.start(0), s.end(s.length - 1)];
    return [0, Number.isFinite(v.duration) ? v.duration : 0];
  }

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  function secondsPerPixelFor(v, e) {
    let spp = CONFIG.secondsPerPixel;
    if (CONFIG.scaleWithDuration) {
      const [start, end] = seekRange(v);
      spp *= clamp(Math.sqrt((end - start) / 120), 1, CONFIG.maxDurationBoost);
    }
    if (e[CONFIG.fineModifier]) spp *= CONFIG.fineFactor;
    return spp;
  }

  function deltaXInPixels(e) {
    if (e.deltaMode === 1) return e.deltaX * 16; // lines
    if (e.deltaMode === 2) return e.deltaX * window.innerWidth; // pages
    return e.deltaX;
  }

  function fmt(t) {
    t = Math.max(0, Math.round(t));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = String(t % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
  }

  // ---------------------------------------------------------------------------
  // On-screen indicator
  // ---------------------------------------------------------------------------
  let overlay = null;
  let overlayHideTimer = 0;

  function getOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    Object.assign(overlay.style, {
      position: "fixed",
      zIndex: "2147483647",
      pointerEvents: "none",
      padding: "6px 12px",
      borderRadius: "8px",
      background: "rgba(0, 0, 0, 0.72)",
      color: "#fff",
      font: '600 15px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      transform: "translate(-50%, -50%)",
      transition: "opacity 150ms",
      opacity: "0",
    });
    return overlay;
  }

  function showOverlay(v, target, startTime) {
    if (!CONFIG.showOverlay) return;
    const el = getOverlay();
    // In element fullscreen only the fullscreen subtree renders.
    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    if (!host) return;
    if (el.parentNode !== host) host.appendChild(el);

    const [, end] = seekRange(v);
    const diff = target - startTime;
    const sign = diff >= 0 ? "+" : "−";
    const arrow = diff >= 0 ? "⏩" : "⏪";
    el.textContent = `${arrow} ${fmt(target)} / ${fmt(end)}  (${sign}${fmt(Math.abs(diff))})`;

    const r = v.getBoundingClientRect();
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.top = `${r.top + r.height * 0.85}px`;
    el.style.opacity = "1";

    clearTimeout(overlayHideTimer);
    overlayHideTimer = setTimeout(() => {
      el.style.opacity = "0";
    }, 700);
  }

  // ---------------------------------------------------------------------------
  // Gesture handling
  // ---------------------------------------------------------------------------
  // gesture = { mode: 'scrub' | 'pass', video, target, startTime, timer }
  let gesture = null;
  let rafPending = false;

  function endGesture() {
    gesture = null;
  }

  function touchGesture() {
    clearTimeout(gesture.timer);
    gesture.timer = setTimeout(endGesture, CONFIG.gestureIdleMs);
  }

  function applySeek() {
    rafPending = false;
    if (!gesture || gesture.mode !== "scrub") return;
    const v = gesture.video;
    if (Math.abs(v.currentTime - gesture.target) < 0.01) return;
    if (CONFIG.useFastSeek && typeof v.fastSeek === "function") v.fastSeek(gesture.target);
    else v.currentTime = gesture.target;
  }

  function onWheel(e) {
    // Pinch-zoom arrives as wheel + ctrlKey; leave it alone.
    if (e.ctrlKey || e.metaKey) return;

    if (!gesture) {
      const ax = Math.abs(e.deltaX);
      const ay = Math.abs(e.deltaY);
      if (ax === 0 && ay === 0) return;

      let video = null;
      if (ax > ay * CONFIG.horizontalRatio) video = findVideoAt(e.clientX, e.clientY);

      gesture =
        video ?
          {
            mode: "scrub",
            video,
            target: video.currentTime,
            startTime: video.currentTime,
            timer: 0,
          }
        : { mode: "pass", timer: 0 };
    }

    touchGesture();
    if (gesture.mode !== "scrub") return;

    // Swallow the event: stops page scrolling, the site's own wheel handlers,
    // and macOS's two-finger swipe back/forward navigation.
    e.preventDefault();
    e.stopImmediatePropagation();

    const v = gesture.video;
    const dir = CONFIG.invert ? -1 : 1;
    const [start, end] = seekRange(v);
    gesture.target = clamp(
      gesture.target + deltaXInPixels(e) * secondsPerPixelFor(v, e) * dir,
      start,
      Math.max(start, end - 0.05),
    );

    showOverlay(v, gesture.target, gesture.startTime);

    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(applySeek);
    }
  }

  window.addEventListener("wheel", onWheel, { capture: true, passive: false });
})();
