/**
 * Desktop performance (Platform Enhancement V1.0): one cached copy of window.scrollY for the homepage loops.
 *
 * Reading window.scrollY inside a requestAnimationFrame loop, after the loop has written styles, makes Chromium
 * recalculate style and layout on the spot (a forced synchronous layout) — measured at ~16 ms per frame during the
 * opening on a 1440×900 desktop. The engine and the thought-card loop each read it every frame. Instead a single
 * passive scroll listener records the value when the page actually scrolls, and the loops read the cached number.
 * layout() code (resize, first frame) calls refreshScrollY() where a fresh read is wanted anyway.
 */
let cached = 0;
let users = 0;
const onScroll = () => {
  cached = window.scrollY;
};

/** Starts tracking (reference-counted). Returns the stop function. */
export function trackScrollY(): () => void {
  if (users++ === 0) {
    cached = window.scrollY;
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--users === 0) window.removeEventListener("scroll", onScroll);
  };
}

/** The last known scroll position — no style or layout work. */
export function scrollYNow(): number {
  return cached;
}

/** Reads window.scrollY now (use only where layout is already being measured) and updates the cache. */
export function refreshScrollY(): number {
  cached = window.scrollY;
  return cached;
}

/**
 * UX V2.0: the chapter controller has just written the scroll position itself (frame.ts, "scroll" phase); record
 * it so the loops rendering in the same frame use it without waiting for the scroll event or reading layout.
 */
export function noteScrollY(y: number): void {
  cached = y;
}
