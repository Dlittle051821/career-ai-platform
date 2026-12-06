/**
 * NW Mobile V1.2 — a viewport height that does not move when a phone browser shows or hides its bars.
 *
 * The story is a fixed stage scaled to fit the visible height. On phones the visible height changes
 * while scrolling (address bar, tool bar, in-app browser chrome), so a stage sized from it rescales
 * mid-scroll: the page appears to zoom, and every scene's scroll position moves.
 *
 * On coarse-pointer devices the story is sized once per screen width from the tallest viewport the
 * browser has reported (its own "large viewport" when it exposes one), and never shrinks again until
 * the width changes (rotation). Fine-pointer devices (desktop) are not affected: they keep measuring
 * the sticky element exactly as before.
 */
export type StableHeight = {
  /** Feed the current width and measured height; returns the height to lay out with. */
  read: (width: number, measured: number) => number;
};

export function createStableHeight(): StableHeight {
  let w = -1,
    h = 0;
  return {
    read(width, measured) {
      if (width !== w) {
        w = width;
        h = measured;
      } else if (measured > h) h = measured;
      return h;
    },
  };
}

export function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

export type ViewportProbe = { measure: () => number; remove: () => void };

/** Measures the browser's small and large viewport heights with two invisible elements; returns the larger. */
export function createViewportProbe(host: HTMLElement): ViewportProbe {
  const make = (unit: string) => {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = `position:fixed;left:0;top:0;width:0;visibility:hidden;pointer-events:none;height:100vh;height:100${unit}`;
    host.appendChild(el);
    return el;
  };
  const small = make("svh"),
    large = make("lvh");
  return {
    measure: () => Math.max(small.clientHeight, large.clientHeight, 0) || window.innerHeight,
    remove: () => {
      small.remove();
      large.remove();
    },
  };
}

/**
 * NW Mobile V1.3 — the scroll distance between chapters on touch devices.
 *
 * On desktop the chapters are 1.4–2.3 screens of scroll apart and the controller completes each wheel gesture.
 * On phones the browser lands the chapters (native scroll snapping) on the snap point nearest to where the
 * finger's own movement ends. For one ordinary swipe to mean one chapter, every chapter is the same distance
 * from the next: half a screen. A drag of a quarter of the screen commits even with no momentum, a small
 * accidental movement returns, and a drag of up to three quarters of the screen still lands on the next chapter
 * rather than the one after. Each transition follows the finger over that half screen.
 * Chosen in emulation (which has no momentum); to be tuned on real devices.
 */
export const V54_TOUCH_GAP = 0.5;

export type ScrollMap = {
  /** story units for a scroll offset (px from the top of the story) */
  toUnits: (px: number, vh: number) => number;
  /** scroll offset (px from the top of the story) for a position in story units */
  toPx: (units: number, vh: number) => number;
};

/** Desktop: one unit = one screen, as always. Touch: chapter k rests at k × V54_TOUCH_GAP screens, linear in between. */
export function createScrollMap(rests: readonly number[], coarse: boolean = isCoarsePointer()): ScrollMap {
  if (!coarse || rests.length < 2) return { toUnits: (px, vh) => px / vh, toPx: (u, vh) => u * vh };
  const g = V54_TOUCH_GAP,
    last = rests.length - 1;
  const span = (k: number) => rests[k + 1]! - rests[k]!;
  const tail = (rests[last]! - rests[0]!) / last; // after the last chapter: the average chapter length
  return {
    toUnits(px, vh) {
      const x = px / vh / g; // in chapters
      if (x <= 0) return rests[0]! + x * span(0);
      if (x >= last) return rests[last]! + (x - last) * tail;
      const k = Math.floor(x);
      return rests[k]! + (x - k) * span(k);
    },
    toPx(u, vh) {
      if (u <= rests[0]!) return ((u - rests[0]!) / span(0)) * g * vh;
      if (u >= rests[last]!) return (last + (u - rests[last]!) / tail) * g * vh;
      let k = 0;
      while (k < last - 1 && u >= rests[k + 1]!) k++;
      return (k + (u - rests[k]!) / span(k)) * g * vh;
    },
  };
}
