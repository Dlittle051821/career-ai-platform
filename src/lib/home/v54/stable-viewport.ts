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
