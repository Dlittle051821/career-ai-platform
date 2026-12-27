/**
 * UX V2.0 — one frame coordinator for the homepage story.
 *
 * Measured on the production build (8a61952, 1440×900): every animation frame of a chapter transition did a
 * forced synchronous style + layout, because the chapter controller's window.scrollTo() ran AFTER the engine and
 * card loops had already written styles in the same frame; and the loops rendered the position one frame late
 * (they learnt it from the next scroll event) and then smoothed it again (a 167 ms follower on top of the
 * controller's own timed ease), which delayed the visible start and left a tail after the chapter had settled.
 *
 * The coordinator runs each frame in two phases from a single requestAnimationFrame:
 *   1. "scroll": the chapter controller — the single authority over the story position — writes the scroll
 *      position while layout is still clean, and publishes it (publishStoryScroll);
 *   2. "render": the engine, the thought cards and the backdrop render from that same position, in the same frame.
 * A callback that throws is reported but never stops the others, so a failing enhancement cannot freeze the page.
 */
import { noteScrollY } from "./scroll-y";

export type FramePhase = "scroll" | "render";

const queues: Record<FramePhase, Map<number, FrameRequestCallback>> = { scroll: new Map(), render: new Map() };
let seq = 0;
let rafId = 0;
const storyListeners = new Set<() => void>();

function run(cb: FrameRequestCallback, now: number) {
  try {
    cb(now);
  } catch (err) {
    queueMicrotask(() => {
      throw err;
    });
  }
}

function flush(now: number) {
  rafId = 0;
  const scroll = [...queues.scroll.values()];
  queues.scroll.clear();
  for (const cb of scroll) run(cb, now);
  // render requests made during the scroll phase (e.g. woken by publishStoryScroll) run in this same frame
  const render = [...queues.render.values()];
  queues.render.clear();
  for (const cb of render) run(cb, now);
}

/** Like requestAnimationFrame, in a phase. Returns a handle for cancelFrame (never 0). */
export function requestFrame(phase: FramePhase, cb: FrameRequestCallback): number {
  const id = ++seq;
  queues[phase].set(id, cb);
  if (!rafId) rafId = requestAnimationFrame(flush);
  return id;
}

export function cancelFrame(id: number): void {
  if (!id) return;
  queues.scroll.delete(id);
  queues.render.delete(id);
  if (rafId && queues.scroll.size === 0 && queues.render.size === 0) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

/**
 * Called by the chapter controller right after it moved the page: records the new position for the loops (no
 * extra layout read) and wakes them so they render it in this frame instead of waiting for the scroll event.
 */
export function publishStoryScroll(y: number): void {
  noteScrollY(y);
  for (const l of [...storyListeners]) run(l, 0);
}

/** Subscribe a loop's wake() to controller-driven moves. Returns the unsubscribe function. */
export function onStoryScroll(listener: () => void): () => void {
  storyListeners.add(listener);
  return () => storyListeners.delete(listener);
}

/** Test helper: pending callbacks per phase. */
export function pendingFrames(): Record<FramePhase, number> {
  return { scroll: queues.scroll.size, render: queues.render.size };
}

/**
 * The first-visit opening can be cut short by a deliberate gesture (wheel, key, committed swipe, scene link):
 * the chapter controller marks the story root, and the engine and the card loop then stop holding the story at
 * the hero and fast-forward the rest of the opening while the transition plays. A returning visit has no hold.
 */
export const INTRO_SKIP_ATTR = "v54IntroSkip";
export const introSkipRequested = (root: HTMLElement): boolean => INTRO_SKIP_ATTR in root.dataset;
/** True while the chapter controller is playing a timed transition: the loops then render the position exactly. */
export const storyLed = (root: HTMLElement): boolean => "v54Moving" in root.dataset;
