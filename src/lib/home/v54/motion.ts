/**
 * NW-V5.4 — ThoughtMotionController: the organic thought motion around the
 * student, layered on the UNCHANGED V4 engine (the N reveal and the N-led
 * scroll story are the engine's; this file never touches its elements).
 *
 *   intro               0 – 3.15 s   the V4 N reveal, unchanged
 *   questions-emerge    3.15 – 7.7 s the portrait resolves (V4 photo timing); the questions emerge one by
 *                                    one from behind the student's head and drift out to their own paths
 *   thoughts-in-motion  afterwards   every card follows its OWN authored loop through 3D space (own
 *                                    waypoints, duration, phase and speed changes); from time to time one
 *                                    question slows into the focal plane — crisp and slightly larger,
 *                                    with no colour accent — then drifts on
 *   hero-exit           Homepage Motion V2.1 — the first scroll plays the hero's hand-over INSIDE the
 *                       N transition window: each question eases a few px away from the student and
 *                       fades while the next scene enters (it replaced V5.4's clarity choreography, in
 *                       which the questions gathered into two columns during the hero's scroll hold —
 *                       an extra 0.6 viewport heights of animation before the next scene could start)
 *   scroll-story        the approved V4 N-led story takes over unchanged
 *
 * Every question is a link to the page that answers it (config.ts `href`). Hovering or focusing one slows
 * it almost to a stop and lifts it slightly, so a moving card is easy to click.
 *
 * Everything is a pure function of time, scroll and (desktop) pointer
 * position — no Math.random, no per-frame randomness — so a refresh, a
 * reverse scroll and a QA capture all land on exactly the same frame.
 */
import { openingClock } from "./opening";
import { stageModeFor } from "./stage";
import {
  EIO,
  EOUT,
  HOLD,
  INTRO,
  INTRO_STORAGE_KEY,
  LAST,
  TRANS,
  clamp,
  lerp,
  sceneStart,
  win,
  type V4Mode,
} from "@/lib/home/v4/engine";
import {
  V54_CARDS,
  V54_DEPTH,
  V54_HEAD,
  V54_SCENE,
  V54_TIMING,
  V54_TITLE_PX,
  type ThoughtMotionConfig,
  type V54Card,
  type V54Waypoint,
} from "./config";
import { refreshScrollY, scrollYNow, trackScrollY } from "./scroll-y"; // Platform Enhancement V1.0
import { cancelFrame, introSkipRequested, onStoryScroll, requestFrame, storyLed } from "./frame"; // UX V2.0

export type V54State = "intro" | "questions-emerge" | "thoughts-in-motion" | "hero-exit" | "scroll-story";
export const V54_STATES: readonly V54State[] = ["intro", "questions-emerge", "thoughts-in-motion", "hero-exit", "scroll-story"];

/**
 * V2.1 — the hero's exit plays over the first three quarters of the N transition into Two Pathways, so it is part
 * of the same move as the next scene's entrance (the hero is still for its whole hold: chapters.ts chapterSpan(0)).
 * In a ≈ 480 ms move that is ≈ 280 ms: the questions fade progressively while the N brings the next scene in.
 */
export const V54_EXIT_SPAN = [HOLD[0], HOLD[0] + 0.75 * TRANS] as const;
/** How far (stage px) a question drifts away from the student, and rises, while it fades out. */
export const V54_EXIT = { drift: { d: 56, m: 28 }, lift: { d: 22, m: 12 } } as const;
/** Hover / focus: a card slows to `slow` of its speed (1 − 0.85), comes up to full opacity, crisp and a little larger. */
export const V54_HOVER = { slow: 0.85, scale: 0.035, shadow: 0.3, easePerS: 10 } as const;
/** Below this opacity a card is hidden (not clickable, not in the tab order). */
export const V54_HIT_OPACITY = 0.08;

export type V54Frame = {
  x: number;
  y: number;
  w: number;
  h: number;
  rotZ: number;
  rotY: number;
  scale: number;
  opacity: number;
  /** depth-of-field blur, px */
  blur: number;
  /** 0…1 shadow strength (nearer cards cast a deeper shadow) */
  shadow: number;
  /** −1…1 where the specular highlight sits across the card (follows its turn) */
  highlight: number;
  /** −1 (far behind the student) … 1 (nearest the viewer) */
  z: number;
  /** true: in front of the portrait; false: behind it (the student occludes it) */
  front: boolean;
  /** 0…1: the card's moment of focus (crisp, a little larger) */
  focus: number;
};

/** 0 → 1 over V54_EXIT_SPAN, linear in scroll: the chapter move that plays it already eases. */
export function exitProgress(s: number): number {
  return clamp(win(s, V54_EXIT_SPAN[0], V54_EXIT_SPAN[1]));
}

/** Scroll units for a scene position t (and hold progress hp) — the inverse of the engine's mapScroll. */
export function scrollFromT(t: number, hp = 0): number {
  const k = Math.min(LAST, Math.floor(t));
  const f = t - k;
  if (f > 0) return sceneStart(k) + (HOLD[k] ?? 0) + f * TRANS;
  return sceneStart(k) + (HOLD[k] ?? 0) * clamp(hp);
}

export const V54_EMERGED = V54_TIMING.emerge + V54_TIMING.emergeDur + V54_TIMING.emergeStagger * (V54_CARDS.length - 1);

export function stateFor(ms: number, s: number, e: number, reduced = false): V54State {
  if (s > 0.0005 && e > 0) return e < 1 ? "hero-exit" : "scroll-story";
  if (ms < INTRO.photo[0]) return "intro";
  if (reduced) return ms < INTRO.photo[1] ? "questions-emerge" : "thoughts-in-motion";
  return ms < V54_EMERGED ? "questions-emerge" : "thoughts-in-motion";
}

const TAU = Math.PI * 2;
const frac = (v: number) => v - Math.floor(v);
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
/** A stable per-card number in [0, 1) from its id — deterministic "randomness" (no Math.random). */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

/** Closed, uniform Catmull-Rom loop through the waypoints: smooth (C¹), and seamless at the loop boundary. */
export function loopPoint(pts: readonly V54Waypoint[], u: number): [number, number, number] {
  const n = pts.length;
  const s = frac(u) * n;
  const i = Math.floor(s),
    t = s - i;
  const P = (k: number) => pts[((k % n) + n) % n]!;
  const p0 = P(i - 1),
    p1 = P(i),
    p2 = P(i + 1),
    p3 = P(i + 2);
  const t2 = t * t,
    t3 = t2 * t;
  const out: [number, number, number] = [0, 0, 0];
  for (let d = 0; d < 3; d++)
    out[d] = 0.5 * (2 * p1[d]! + (-p0[d]! + p2[d]!) * t + (2 * p0[d]! - 5 * p1[d]! + 4 * p2[d]! - p3[d]!) * t2 + (-p0[d]! + 3 * p1[d]! - 3 * p2[d]! + p3[d]!) * t3);
  return out;
}

/** Where the card is on its own loop (0…1, unwarped) at time ms. */
export function loopPhase(m: ThoughtMotionConfig, ms: number): number {
  return frac((ms - V54_TIMING.pathStart) / m.duration + m.phaseOffset);
}

/**
 * The card's own clock → its position along its path. Two gentle,
 * monotonic warps: it slows into its focus moment (if it has one), and every
 * card breathes with its own small acceleration and deceleration.
 */
export function warpedPhase(m: ThoughtMotionConfig, seed: number, p: number): number {
  let w = p;
  if (m.focusHold) w = w - (V54_TIMING.focusDwell * Math.sin(TAU * (w - m.focusHold.at))) / TAU;
  return w - (0.22 * Math.sin(2 * TAU * w + seed * TAU)) / (2 * TAU);
}

/** 0…1: how much the card is in its moment of focus at loop phase p. */
export function focusAt(m: ThoughtMotionConfig, p: number): number {
  if (!m.focusHold) return 0;
  const d0 = Math.abs(p - m.focusHold.at);
  const d = Math.min(d0, 1 - d0);
  const inner = m.focusHold.hold / 2 - 0.02;
  return 1 - smooth((d - inner) / 0.05);
}

/** Depth → scale (shared curve, then each card's own range). */
export function depthScale(m: ThoughtMotionConfig, z: number): number {
  const zs = [-1, -0.3, 0, 0.55, 1];
  const sc = V54_DEPTH.scale;
  let base: number = sc[4];
  for (let i = 0; i < 4; i++)
    if (z <= zs[i + 1]!) {
      base = lerp(sc[i]!, sc[i + 1]!, clamp((z - zs[i]!) / (zs[i + 1]! - zs[i]!)));
      break;
    }
  return base * lerp(m.scaleRange[0], m.scaleRange[1], (z + 1) / 2);
}

/** Depth → depth-of-field blur: sharpest at the focal plane, a little soft in front, softer behind. */
export function depthBlur(m: ThoughtMotionConfig, z: number): number {
  const fp = V54_DEPTH.focalPlane;
  const [b0, b1] = m.blurRange;
  return z >= fp ? b0 + ((z - fp) / (1 - fp)) * 0.5 : b0 + ((fp - z) / (1 + fp)) * (b1 - b0);
}

export const depthOpacity = (z: number) =>
  z >= V54_DEPTH.fadeFrom ? 1 : lerp(1, V54_DEPTH.farOpacity, (V54_DEPTH.fadeFrom - z) / (1 + V54_DEPTH.fadeFrom));

/**
 * Scene C — one moment of focus at a time: of the cards whose own focus
 * window is open, only the one most in focus shows it (ties: the earlier
 * card in V54_CARDS). Pure, so every card agrees on the same winner.
 */
export function focusWinner(mode: V4Mode, ms: number): string | null {
  let best: string | null = null,
    bestF = 0;
  for (const c of V54_CARDS) {
    const m = c.motion[mode];
    if (!m?.focusHold) continue;
    const f = focusAt(m, loopPhase(m, ms));
    if (f > bestF + 1e-9) {
      bestF = f;
      best = c.id;
    }
  }
  return best;
}

/** Everything a card's look derives from its point on its own path. */
export function pathPose(mode: V4Mode, card: V54Card, ms: number): Omit<V54Frame, "opacity"> & { p: number } {
  const m = card.motion[mode]!;
  const seed = seedOf(card.id);
  const p = loopPhase(m, ms);
  const w = warpedPhase(m, seed, p);
  const [x, y, zRaw] = loopPoint(m.waypoints, w);
  // the smooth curve can overshoot a waypoint slightly; depth stays within −1…1
  const z = clamp(zRaw, -1, 1);
  const focus = focusWinner(mode, ms) === card.id ? focusAt(m, p) : 0;
  const [cw, ch] = card.size[mode]!;
  const yaw = lerp(m.rotationRange.yaw[0], m.rotationRange.yaw[1], 0.5 + 0.5 * Math.sin(TAU * w + seed * 7));
  const roll = lerp(m.rotationRange.roll[0], m.rotationRange.roll[1], 0.5 + 0.5 * Math.sin(TAU * w + seed * 13 + 1.7));
  return {
    p,
    x,
    y,
    w: cw,
    h: ch,
    // in focus a card turns a little more toward the viewer
    rotY: yaw * (1 - 0.5 * focus),
    rotZ: roll * (1 - 0.5 * focus),
    scale: depthScale(m, z) * (1 + 0.05 * focus),
    blur: depthBlur(m, z) * (1 - focus),
    shadow: 0.2 + 0.8 * ((z + 1) / 2),
    highlight: clamp(yaw / 26, -1, 1),
    z,
    front: m.zIndexBehaviour === "front" || z >= 0,
    focus,
  };
}

export type V54CardInput = {
  mode: V4Mode;
  card: V54Card;
  /** index in emergence order (0 = nearest) */
  idx: number;
  ms: number;
  s: number;
  reduced: boolean;
  /** pointer parallax, −1…1 on each axis (0 when off) */
  pointer?: { x: number; y: number };
  /** 0…1: hovered or focused (eased) */
  hover?: number;
};

/**
 * The whole card choreography as a pure function of time, scroll and
 * pointer — a refresh, a reverse scroll and a QA capture all land on the
 * same frame.
 */
export function cardFrame(i: V54CardInput): V54Frame {
  const e = exitProgress(i.s);
  const head = V54_HEAD[i.mode];
  // reduced motion: every card holds its pose from the reference keyframe
  const t = i.reduced ? V54_TIMING.keyframe : i.ms;
  const pose = pathPose(i.mode, i.card, t);
  let f: V54Frame = { ...pose, opacity: depthOpacity(pose.z) };

  if (i.reduced) f.opacity *= win(i.ms, INTRO.photo[0], INTRO.photo[1]);
  else {
    // Scene A: the question emerges from behind the student's head and drifts out to its path
    const a0 = V54_TIMING.emerge + i.idx * V54_TIMING.emergeStagger;
    const em = EOUT(win(i.ms, a0, a0 + V54_TIMING.emergeDur));
    if (em < 1) {
      const fx = head.cx + (pose.x - head.cx) * 0.22,
        fy = head.cy + (pose.y - head.cy) * 0.22;
      f = {
        ...f,
        x: lerp(fx, pose.x, em),
        y: lerp(fy, pose.y, em),
        z: lerp(-0.8, pose.z, em),
        scale: f.scale * lerp(0.8, 1, em),
        blur: Math.max(f.blur, (1 - em) * 2.5),
        front: pose.front && em >= 0.8,
        focus: f.focus * em,
        opacity: f.opacity * EIO(win(i.ms, a0, a0 + V54_TIMING.emergeDur * 0.5)),
      };
    }
    // subtle pointer parallax: nearer cards move more (desktop, fine pointers)
    if (i.pointer) {
      const k = (f.z + 1) / 2;
      f.x += i.pointer.x * V54_TIMING.parallax.x * k;
      f.y += i.pointer.y * V54_TIMING.parallax.y * k;
    }
  }

  // hover / focus: the card comes up to full strength (crisp, a little nearer) — same place, no layout change
  const h = clamp(i.hover ?? 0);
  if (h > 0) {
    f = {
      ...f,
      opacity: lerp(f.opacity, Math.max(f.opacity, 1), h),
      blur: lerp(f.blur, 0, h),
      scale: f.scale * (1 + V54_HOVER.scale * h),
      shadow: Math.min(1, f.shadow + V54_HOVER.shadow * h),
    };
  }

  // the hero hands over: each question eases a little away from the student and fades (the farthest first),
  // transform and opacity only, while the N transition brings in the next scene
  if (e > 0) {
    if (i.reduced) f = { ...f, opacity: f.opacity * (1 - e) };
    else {
      const delay = (1 - i.idx / Math.max(1, V54_CARDS.length - 1)) * 0.2;
      const w = clamp((e - delay) / (1 - delay));
      // the drift decelerates (ease-out); the fade is even across the span, so it reads as a fade, not a blink
      const q = EOUT(w);
      const dx = f.x - head.cx,
        dy = f.y - head.cy;
      const len = Math.hypot(dx, dy) || 1;
      const reach = V54_EXIT.drift[i.mode] * (0.65 + 0.35 * ((f.z + 1) / 2));
      f = {
        ...f,
        x: f.x + (dx / len) * reach * q,
        y: f.y + (dy / len) * reach * q - V54_EXIT.lift[i.mode] * q,
        scale: f.scale * (1 - 0.04 * q),
        opacity: f.opacity * (1 - w),
        focus: f.focus * (1 - w),
      };
    }
  }
  return f;
}

/** Emergence order: the nearest questions first, then outwards. */
const EMERGE_ORDER = ["right-path", "good-career", "university", "earn", "abroad", "study", "grow", "trust-ai", "salary"];

/** Cards shown in a mode, in emergence order. */
export function cardsFor(mode: V4Mode): { card: V54Card; idx: number }[] {
  const shown = V54_CARDS.filter((c) => c.motion[mode] !== undefined && c.size[mode] !== undefined);
  const order = [...shown].sort((a, b) => EMERGE_ORDER.indexOf(a.id) - EMERGE_ORDER.indexOf(b.id));
  return order.map((card, idx) => ({ card, idx }));
}

/** The title size for a mode (CSS px at depth 0). */
export const titlePx = (mode: V4Mode) => V54_TITLE_PX[mode];

type FrameHook = (ms: number, t: number, opts?: Record<string, unknown>) => void;

/**
 * Starts the ThoughtMotionController on the V5.3 root. Call AFTER
 * startV4Engine(root) (it follows the engine's QA hook). Returns cleanup.
 */
export function startThoughtMotion(root: HTMLElement, options: { capture?: boolean } = {}): () => void {
  const sticky = root.querySelector<HTMLElement>("[data-nw4-sticky]");
  const scroller = root.querySelector<HTMLElement>("[data-nw4-scroller]");
  if (!sticky || !scroller) return () => {};
  const stopScrollY = trackScrollY();
  const els = new Map<string, HTMLElement>();
  root.querySelectorAll<HTMLElement>("[data-v54-card]").forEach((el) => els.set(el.dataset.v54Card!, el));
  const fades = Array.from(root.querySelectorAll<HTMLElement>("[data-v54-fade]"));
  // V2.1 — hover / focus per card: a set of active cards, the eased value, and each card's own clock lag (a
  // hovered card slows, and carries on from where it is when the pointer leaves — never a jump)
  const active = new Set<string>();
  const hov = new Map<string, number>();
  const lag = new Map<string, number>();
  const hidden = new Map<string, boolean>();
  const touchRelease = new Map<string, number>();
  /** true once the fully exited hero has been drawn (nothing to redraw until the story comes back) */
  let parked = false;
  const scene = root.querySelector<HTMLElement>("[data-v54-scene]");

  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const flow = root.hasAttribute("data-v54-flow"); // NW Mobile native scroll: the cards hold their composed frame
  let reduced = mql.matches || flow;
  // pointer parallax: target and smoothed value, -1..1 on each axis
  const ptr = { tx: 0, ty: 0, x: 0, y: 0 };
  let ptrOn = false;
  let mode: V4Mode = "d";
  let list = cardsFor(mode);
  let raf = 0,
    running = true,
    frozen = false;
  const start = performance.now();
  let skip = false;
  try {
    skip = !options.capture && window.sessionStorage.getItem(INTRO_STORAGE_KEY) === "1";
  } catch {
    /* no storage: play the intro */
  }
  let clockOffset = skip || flow ? V54_EMERGED : 0; // native scroll: the cards are already in place
  let ms = clockOffset,
    sS = 0,
    last = start,
    scrollerTop = 0,
    vh = 1;

  // last written size per card: width/height are only touched when they change (mode switch), never per orbit frame
  const sizes = new Map<string, string>();

  function layout() {
    vh = flow ? window.innerHeight : sticky!.clientHeight || window.innerHeight;
    mode = flow ? "m" : stageModeFor(window.innerWidth, vh); // V5.4: same stage rule as the engine adapter
    list = cardsFor(mode);
    scrollerTop = scroller!.getBoundingClientRect().top + refreshScrollY();
    root.dataset.v54Mode = mode;
    // header scale: unlike the V4 capsule (never smaller than native), the V5 navigation is part of the
    // approved composition, so it follows the stage both ways (clamped for legibility)
    const W = mode === "d" ? 1440 : 390,
      H = mode === "d" ? 900 : 844;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const sc = flow && vw <= 600 ? vw / W : Math.min(vw / W, vh / H); // native scroll: phones size from the width alone
    const z = clamp(sc, mode === "d" ? 0.62 : 0.85, 2);
    // V5.4: the stage is bottom-anchored and full-bleed; the header aligns with the stage's content
    // columns horizontally and always sits at the top of the viewport
    const ox = (vw - W * sc) / 2;
    const inset = mode === "d" ? 40 : 14;
    root.style.setProperty("--v54-hz", z.toFixed(4));
    root.style.setProperty("--v54-hx", `${((ox + inset * sc) / z).toFixed(2)}px`);
    root.style.setProperty("--v54-hy", `${(((mode === "d" ? 24 : 14) * sc) / z).toFixed(2)}px`);
    root.style.setProperty("--v54-fs", `${titlePx(mode)}px`);
    ptrOn = mode === "d" && fine.matches && !options.capture;
    sizes.clear();
    for (const [id, el] of els) el.style.display = list.some((l) => l.card.id === id) ? "" : "none";
  }

  const scrollUnits = () => (flow ? 0 : Math.max(0, scrollYNow() - scrollerTop) / vh); // cached: no forced layout

  function draw() {
    const e = exitProgress(sS);
    const pointer = ptrOn && !reduced ? { x: ptr.x, y: ptr.y } : undefined;
    let focused = "";
    for (const { card, idx } of list) {
      const el = els.get(card.id);
      if (!el) continue;
      const f = cardFrame({ mode, card, idx, ms: ms - (lag.get(card.id) ?? 0), s: sS, reduced, pointer, hover: hov.get(card.id) ?? 0 });
      if (f.focus > 0.5) focused = card.id;
      const size = `${f.w.toFixed(1)}x${f.h.toFixed(1)}`;
      if (sizes.get(card.id) !== size) {
        sizes.set(card.id, size);
        el.style.width = `${f.w.toFixed(1)}px`;
        el.style.height = `${f.h.toFixed(1)}px`;
      }
      el.style.transform = `translate3d(${(f.x - f.w / 2).toFixed(1)}px,${(f.y - f.h / 2).toFixed(1)}px,0) perspective(1000px) rotateY(${f.rotY.toFixed(2)}deg) rotateZ(${f.rotZ.toFixed(2)}deg) scale(${f.scale.toFixed(4)})`;
      el.style.opacity = f.opacity.toFixed(3);
      // a card too faint to see is not clickable and leaves the tab order ("" inherits the scene's own visibility)
      const hide = f.opacity < V54_HIT_OPACITY;
      if (hidden.get(card.id) !== hide) {
        hidden.set(card.id, hide);
        el.style.visibility = hide ? "hidden" : "";
      }
      // depth-of-field: quantised so the blur only repaints when it visibly changes; 0 for every near card
      const b = Math.round(f.blur * 10) / 10;
      el.style.filter = b >= 0.1 ? `blur(${b}px)` : "";
      // occlusion: cards behind the student sit under the portrait (z 10), the rest above it; depth orders each group.
      // A hovered / focused card rises to the top of its own group (still behind him if it was), so a neighbour
      // drifting across it cannot take the pointer while it is being clicked.
      const lifted = (hov.get(card.id) ?? 0) > 0.5;
      el.style.zIndex = String(f.front ? (lifted ? 29 : 20 + Math.round((f.z + 1) * 4)) : lifted ? 9 : 2 + Math.round((f.z + 1) * 3));
      el.style.setProperty("--v54-sh", f.shadow.toFixed(3));
      el.style.setProperty("--v54-hl", f.highlight.toFixed(3));
      el.style.setProperty("--v54-focus", f.focus.toFixed(3));
      el.dataset.focus = f.focus > 0.5 ? "true" : "false";
    }
    const settle = reduced ? win(ms, INTRO.photo[0], INTRO.photo[1]) : EOUT(win(ms, 3600, 5600));
    for (const el of fades) el.style.opacity = (settle * (1 - e)).toFixed(3);
    if (scene) {
      // the horizon fades in with the portrait, settles from a slightly closer view during the reveal, and
      // rises a few px as the hero hands over — transform and opacity only; static for reduced motion
      const zoom = reduced ? 1.03 : lerp(V54_SCENE.introScale, 1.03, EOUT(win(ms, 3000, 7600)));
      const rise = reduced ? 0 : -V54_SCENE.scrollRise * e;
      scene.style.opacity = settle.toFixed(3);
      scene.style.transform = `translate3d(0,${rise.toFixed(1)}px,0) scale(${(zoom - 0.015 * e).toFixed(4)})`;
    }
    if (root.dataset.v54Focus !== focused) root.dataset.v54Focus = focused;
    const st = stateFor(ms, sS, e, reduced);
    if (root.dataset.v54State !== st) root.dataset.v54State = st;
  }

  /** eases each card's hover value and slows its clock while it is hovered or focused; true while still easing */
  function stepHover(dt: number): boolean {
    let easing = false;
    for (const id of els.keys()) {
      const to = active.has(id) ? 1 : 0;
      const from = hov.get(id) ?? 0;
      if (from === to) continue;
      // native scroll (phones) runs no loop: the change is drawn at once
      const k = flow ? 1 : Math.min(1, dt * V54_HOVER.easePerS);
      let v = from + (to - from) * k;
      if (Math.abs(v - to) < 0.01) v = to;
      hov.set(id, v);
      easing = true;
    }
    for (const [id, v] of hov) if (v > 0) lag.set(id, (lag.get(id) ?? 0) + dt * 1000 * V54_HOVER.slow * v);
    return easing;
  }

  function tick(now: number) {
    raf = 0;
    if (!running || frozen) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ms = (skip ? now - start : openingClock(now - start)) + clockOffset;
    const engineIntroMs = skip ? Infinity : now - start;
    const target = engineIntroMs < INTRO.holdScroll && !introSkipRequested(root) ? 0 : scrollUnits();
    // UX V2.0: during a timed chapter transition render the controller's position exactly (see frame.ts)
    sS = reduced || storyLed(root) ? target : sS + (target - sS) * Math.min(1, dt * 6);
    const pk = Math.min(1, dt * V54_TIMING.parallax.smoothing);
    ptr.x += (ptr.tx - ptr.x) * pk;
    ptr.y += (ptr.ty - ptr.y) * pk;
    if (Math.abs(sS - target) < 1e-4) sS = target;
    // V2.1: past the hero's exit nothing of the hero shows — follow the story at once, draw the exited frame once,
    // and then neither ease nor redraw while later scenes play (it used to redraw nine hidden cards per frame)
    const away = sS >= V54_EXIT_SPAN[1] && target >= V54_EXIT_SPAN[1];
    if (away) sS = target;
    const easing = stepHover(dt) && !flow;
    if (!skip && (scrollUnits() > 4 / vh || introSkipRequested(root)) && ms < INTRO.fastForwardUntil) clockOffset += dt * 1000 * 3;
    if (!(away && parked)) draw();
    parked = away;
    // the loop runs while the hero's questions can be seen: they have fully faded at the end of the exit span
    // (the rest of the N transition and every later scene need no card frames)
    const heroVisible = sS < V54_EXIT_SPAN[1];
    if (flow) {
      raf = 0; // native scroll: one frame per layout, no running loop
      return;
    }
    if (heroVisible || easing || Math.abs(sS - target) > 1e-4) raf = requestFrame("render", tick);
  }
  function wake() {
    if (!raf && running && !frozen) {
      last = performance.now();
      raf = requestFrame("render", tick);
    }
  }
  const onScroll = () => {
    if (!flow) wake();
  };
  const onPointer = (e: PointerEvent) => {
    if (!ptrOn || e.pointerType !== "mouse") return;
    ptr.tx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    ptr.ty = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    wake();
  };
  // V2.1 — pointer / focus on a card (no React state: a set, read by the frame loop)
  const cardOf = (ev: Event) => (ev.currentTarget as HTMLElement).dataset.v54Card ?? "";
  const on = (id: string) => {
    if (!id) return;
    active.add(id);
    els.get(id)!.dataset.hover = "true";
    wake();
  };
  const off = (id: string) => {
    if (!id) return;
    active.delete(id);
    delete els.get(id)!.dataset.hover;
    wake();
  };
  const onEnter = (ev: PointerEvent) => {
    if (ev.pointerType !== "touch") on(cardOf(ev));
  };
  const onLeave = (ev: PointerEvent) => {
    const id = cardOf(ev);
    if (ev.pointerType !== "touch" && !els.get(id)?.contains(document.activeElement)) off(id);
  };
  // touch: the card holds still from the moment the finger lands until shortly after it lifts, so a tap lands
  const onDown = (ev: PointerEvent) => {
    if (ev.pointerType !== "touch") return;
    const id = cardOf(ev);
    window.clearTimeout(touchRelease.get(id));
    on(id);
  };
  const onUp = (ev: PointerEvent) => {
    if (ev.pointerType !== "touch") return;
    const id = cardOf(ev);
    touchRelease.set(id, window.setTimeout(() => off(id), 450));
  };
  const onFocusIn = (ev: FocusEvent) => on(cardOf(ev));
  const onFocusOut = (ev: FocusEvent) => off(cardOf(ev));
  const cardListeners: [string, EventListener][] = [
    ["pointerenter", onEnter as EventListener],
    ["pointerleave", onLeave as EventListener],
    ["pointerdown", onDown as EventListener],
    ["pointerup", onUp as EventListener],
    ["pointercancel", onUp as EventListener],
    ["focusin", onFocusIn as EventListener],
    ["focusout", onFocusOut as EventListener],
  ];
  for (const el of els.values()) for (const [type, fn] of cardListeners) el.addEventListener(type, fn);

  const onResize = () => {
    layout();
    parked = false;
    draw();
    wake();
  };
  const onMotion = () => {
    reduced = mql.matches || flow;
    draw();
    wake();
  };
  const onVisibility = () => {
    if (document.hidden) {
      if (raf) cancelFrame(raf);
      raf = 0;
    } else wake();
  };

  layout();
  draw();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  mql.addEventListener("change", onMotion);
  document.addEventListener("visibilitychange", onVisibility);
  const stopStory = onStoryScroll(() => {
    if (!flow) wake();
  }); // UX V2.0: render controller-driven moves in the same frame
  wake();

  const w = window as unknown as { __nw4Frame?: FrameHook; __nw54Frame?: FrameHook };
  const engineFrame = options.capture ? w.__nw4Frame : undefined;
  if (engineFrame) {
    w.__nw4Frame = (fms, t, o = {}) => {
      engineFrame(fms, t, o);
      frozen = true;
      if (raf) cancelFrame(raf);
      raf = 0;
      reduced = Boolean(o.reduced) || mql.matches || flow;
      layout();
      ms = fms;
      sS = scrollFromT(t, typeof o.hp === "number" ? o.hp : 0);
      draw();
    };
    w.__nw54Frame = w.__nw4Frame;
  }

  return () => {
    running = false;
    if (raf) cancelFrame(raf);
    window.removeEventListener("scroll", onScroll);
    stopScrollY();
    stopStory();
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    mql.removeEventListener("change", onMotion);
    document.removeEventListener("visibilitychange", onVisibility);
    for (const el of els.values()) {
      for (const [type, fn] of cardListeners) el.removeEventListener(type, fn);
      delete el.dataset.hover;
    }
    for (const t of touchRelease.values()) window.clearTimeout(t);
    if (engineFrame) {
      w.__nw4Frame = engineFrame;
      delete w.__nw54Frame;
    }
    delete root.dataset.v54State;
    delete root.dataset.v54Focus;
    if (scene) {
      scene.style.opacity = "";
      scene.style.transform = "";
    }
  };
}
