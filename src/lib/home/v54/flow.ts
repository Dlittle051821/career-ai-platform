/**
 * NW Mobile native scroll — the phone homepage as ordinary sections.
 *
 * On the portrait stage the seven scenes are stacked down the page and the browser scrolls them like any other
 * page: no sticky stage, no chapter controller, no snapping, no script that moves the page, and nothing drawn
 * from the scroll position. This module adds the only motion left: each section fades up once when it first
 * comes into view (CSS transition, see mobile-flow.css) and then stays put.
 *
 * Desktop and landscape keep the cinematic story unchanged; V54Motion decides which one starts.
 */
import { V54_CHAPTERS } from "./chapters";

/** Same rule as the portrait stage (stage.ts): narrow, or taller than wide. */
export const V54_FLOW_QUERY = "(max-width: 699.98px), (max-aspect-ratio: 86/100)";

/* Returning to the homepage (Back, Forward, reload) should land where the visitor left. The browser restores the
 * scroll position before these sections have their final height, so the position is kept here — for this tab
 * only — and applied once the sections are laid out. A fresh visit always starts at the top. */
const PLACE_KEY = "nw54:flow-y";
let lastHistoryMove = -Infinity;
let documentStarted = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (lastHistoryMove = performance.now()));

export type V54Flow = { stop: () => void; go: (scene: number) => void };

export function startFlow(root: HTMLElement): V54Flow {
  const layers = Array.from(root.querySelectorAll<HTMLElement>(".nw4-layer"));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const topOf = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY;
  const go = (scene: number) => {
    const el = layers[Math.max(0, Math.min(layers.length - 1, Math.round(scene)))];
    if (el) window.scrollTo({ top: topOf(el), behavior: reduced.matches ? "instant" : "smooth" });
  };

  // one entrance per section, then it stays
  let reveal: IntersectionObserver | null = null;
  let label: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === "undefined") {
    layers.forEach((l) => (l.dataset.in = ""));
  } else {
    root.dataset.v54FlowIo = "";
    reveal = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.in = "";
          reveal?.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
    );
    layers.forEach((l, k) => {
      if (k === 0) l.dataset.in = "";
      else reveal!.observe(l);
    });
    // the section under the header names the current chapter (the header and analytics read it)
    label = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const ch = V54_CHAPTERS[layers.indexOf(e.target as HTMLElement)];
          if (ch && root.dataset.v54Chapter !== ch.id) root.dataset.v54Chapter = ch.id;
        }
      },
      { rootMargin: "-12% 0px -80% 0px", threshold: 0 },
    );
    layers.forEach((l) => label!.observe(l));
  }
  root.dataset.v54Chapter = V54_CHAPTERS[0]!.id;

  // where the visitor left (see PLACE_KEY)
  const navType = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  const returning = performance.now() - lastHistoryMove < 2500 || (!documentStarted && (navType === "reload" || navType === "back_forward"));
  documentStarted = true;
  let touched = false;
  let saveTimer = 0;
  let restoreTimer = 0;
  let saving = !returning;
  const readPlace = () => {
    try {
      return Number(sessionStorage.getItem(PLACE_KEY) ?? 0);
    } catch {
      return 0;
    }
  };
  const onScroll = () => {
    if (!saving || saveTimer) return;
    saveTimer = window.setTimeout(() => {
      saveTimer = 0;
      try {
        sessionStorage.setItem(PLACE_KEY, String(Math.round(window.scrollY)));
      } catch {
        /* private mode: nothing to keep */
      }
    }, 200);
  };
  const onTouch = () => {
    touched = true;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("touchstart", onTouch, { passive: true });
  window.addEventListener("wheel", onTouch, { passive: true });
  if (returning) {
    const want = readPlace();
    const apply = () => {
      if (!touched && want > 0 && Math.abs(window.scrollY - want) > 2) window.scrollTo({ top: want, behavior: "instant" });
    };
    requestAnimationFrame(() => requestAnimationFrame(apply));
    restoreTimer = window.setTimeout(() => {
      restoreTimer = 0;
      apply();
      saving = true;
    }, 450);
  }

  // "Watch how it works": one smooth scroll to the next section (the guided tour belongs to the desktop story)
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-v54-tour]"));
  const onTour = () => go(1);
  for (const b of buttons) b.addEventListener("click", onTour);

  return {
    go,
    stop() {
      window.clearTimeout(saveTimer);
      window.clearTimeout(restoreTimer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("wheel", onTouch);
      reveal?.disconnect();
      label?.disconnect();
      for (const b of buttons) b.removeEventListener("click", onTour);
      for (const l of layers) delete l.dataset.in;
      delete root.dataset.v54FlowIo;
    },
  };
}
