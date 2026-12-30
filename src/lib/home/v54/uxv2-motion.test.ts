import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TAIL_RESUME_MS, V54_SCROLL, WheelIntent, easeFromVelocity, easeInOutCubic, planChapter } from "./chapters";
import { pointOnRoute } from "../v562/two-pathways";

const read = (rel: string) => readFileSync(path.resolve(__dirname, rel), "utf8");
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("UX V2.0 — frame coordinator", () => {
  afterEach(() => vi.unstubAllGlobals());

  async function fresh() {
    vi.resetModules();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => (frames.push(cb), frames.length));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const m = await import("./frame");
    const tick = (t = 16) => {
      const cbs = frames.splice(0);
      for (const cb of cbs) cb(t);
    };
    return { m, tick, frames };
  }

  it("runs the scroll phase before the render phase, in one requestAnimationFrame", async () => {
    const { m, tick, frames } = await fresh();
    const order: string[] = [];
    m.requestFrame("render", () => order.push("render"));
    m.requestFrame("scroll", () => order.push("scroll"));
    expect(frames).toHaveLength(1);
    tick();
    expect(order).toEqual(["scroll", "render"]);
  });

  it("a render request made during the scroll phase runs in the same frame; one made while rendering, in the next", async () => {
    const { m, tick } = await fresh();
    const order: string[] = [];
    m.requestFrame("scroll", () => m.requestFrame("render", () => order.push("same frame")));
    m.requestFrame("render", () => m.requestFrame("render", () => order.push("next frame")));
    tick();
    expect(order).toEqual(["same frame"]);
    tick();
    expect(order).toEqual(["same frame", "next frame"]);
  });

  it("a failing callback does not stop the others, and cancelFrame removes a request", async () => {
    const { m, tick } = await fresh();
    const ran: string[] = [];
    m.requestFrame("render", () => {
      throw new Error("boom");
    });
    const id = m.requestFrame("render", () => ran.push("cancelled"));
    m.requestFrame("render", () => ran.push("ok"));
    m.cancelFrame(id);
    const errors: unknown[] = [];
    const onErr = (e: unknown) => errors.push(e);
    process.on("uncaughtException", onErr);
    tick();
    await new Promise((r) => setTimeout(r, 0));
    process.off("uncaughtException", onErr);
    expect(ran).toEqual(["ok"]);
    expect(m.pendingFrames()).toEqual({ scroll: 0, render: 0 });
  });

  it("publishStoryScroll updates the shared scroll cache and wakes subscribed loops", async () => {
    const { m } = await fresh();
    const sy = await import("./scroll-y");
    let woke = 0;
    const off = m.onStoryScroll(() => woke++);
    m.publishStoryScroll(1234);
    expect(sy.scrollYNow()).toBe(1234);
    expect(woke).toBe(1);
    off();
    m.publishStoryScroll(10);
    expect(woke).toBe(1);
  });
});

describe("UX V2.0 — gesture detection hardening", () => {
  const replay = (pairs: [number, number][]) => {
    const w = new WheelIntent();
    let t = 0;
    return pairs.map(([gap, d]) => w.feed((t += gap), d)).filter(Boolean);
  };
  it("an inertia tail delivered with gaps (busy main thread) is still one gesture", () => {
    const tail: [number, number][] = [[0, 2], [121, 5], [133, 9], [99, 14], [139, 19], [98, 23], [156, 25], [79, 24], [180, 22], [124, 20], [181, 18], [321, 16], [263, 14], [247, 12], [249, 11], [195, 10], [92, 9], [113, 8], [156, 7], [247, 6], [173, 6], [192, 5], [206, 5], [262, 4], [144, 4], [71, 3]];
    expect(replay(tail)).toEqual([1]);
  });
  it("two mouse-wheel notches 300 ms apart are two intents; a pause longer than the tail window starts a new gesture", () => {
    expect(replay([[0, 100], [300, 100]])).toEqual([1, 1]);
    expect(replay([[0, 40], [16, 30], [16, 20], [TAIL_RESUME_MS + 50, 15], [16, 20]])).toEqual([1, 1]);
  });
  it("a fresh swipe that rises again after a tail is a new gesture, even within the tail window", () => {
    const tail: [number, number][] = [[0, 30], ...Array.from({ length: 18 }, (_, i) => [16, Math.round(30 * 0.93 ** (i + 1))] as [number, number])];
    expect(replay([...tail, [250, 9], [16, 12], [16, 25], [16, 40], [16, 55]])).toEqual([1, 1]);
  });
  it("trade-off: a resumed tail that never rises again stays one gesture (no extra chapter)", () => {
    const tail: [number, number][] = [[0, 30], ...Array.from({ length: 18 }, (_, i) => [16, Math.round(30 * 0.93 ** (i + 1))] as [number, number])];
    expect(replay([...tail, [400, 8], [16, 7], [16, 6], [300, 5], [16, 4]])).toEqual([1]);
  });
});

describe("UX V2.0 — prompt, continuous transitions", () => {
  // Homepage Motion V2.1 approved delta: lead 1 and ≈ 480 ms moves (V2.0: lead 0.5, 1150 ms — >= 3 % in 100 ms)
  it("intent-driven moves start moving at once: >= 3 % of the distance in the first frame, > 20 % in the first 100 ms", () => {
    const plan = planChapter(0, 1);
    expect(easeFromVelocity(16.7 / plan.durationMs, V54_SCROLL.intentLead)).toBeGreaterThan(0.03);
    expect(easeFromVelocity(100 / plan.durationMs, V54_SCROLL.intentLead)).toBeGreaterThan(0.2);
    expect(easeInOutCubic(100 / 1150)).toBeLessThan(0.005); // the V5.4 curve at the V5.4 duration, for the record
  });
  it("the curve is monotonic, starts at 0 and arrives at rest at 1", () => {
    let prev = 0;
    for (let i = 1; i <= 100; i++) {
      const v = easeFromVelocity(i / 100, V54_SCROLL.intentLead);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(easeFromVelocity(0, V54_SCROLL.intentLead)).toBe(0);
    expect(easeFromVelocity(1, V54_SCROLL.intentLead)).toBeCloseTo(1, 12);
    const d = easeFromVelocity(1, V54_SCROLL.intentLead) - easeFromVelocity(0.999, V54_SCROLL.intentLead);
    expect(d).toBeLessThan(0.0001);
  });
  // Homepage Motion V2.1 approved delta: one transition ≈ 480 ms (was 1150 ms), multi-chapter jumps capped at 1.1 s
  it("durations: one transition ≈ 480 ms, never under 360 ms, a long jump at most 1.1 s", () => {
    expect(V54_SCROLL.msPerUnit).toBeCloseTo(480 / 0.95, 6);
    expect([V54_SCROLL.minMs, V54_SCROLL.maxMs]).toEqual([360, 1100]);
  });
});

describe("UX V2.0 — one authority over the story position", () => {
  const ch = code(read("chapters.ts"));
  const engine = code(read("engine.ts"));
  const motion = code(read("motion.ts"));
  const backdrop = code(read("backdrop.ts"));

  it("the chapter controller plays transitions in the scroll phase and publishes every position it writes", () => {
    expect(ch).toMatch(/raf = requestFrame\("scroll", frame\)/);
    const jump = ch.slice(ch.indexOf("const jump = "), ch.indexOf("const skipIntro"));
    expect(jump).toMatch(/window\.scrollTo\([\s\S]*publishStoryScroll\(window\.scrollY\)/);
    expect(ch).not.toMatch(/requestAnimationFrame\(frame\)/);
  });
  it("engine, thought cards and backdrop render in the render phase, follow the controller exactly while it leads, and unsubscribe on stop", () => {
    for (const [name, src] of [["engine", engine], ["motion", motion]] as const) {
      expect(src, name).toMatch(/requestFrame\("render", tick\)/);
      expect(src, name).not.toMatch(/requestAnimationFrame\(tick\)/);
      expect(src, name).toMatch(/sS = reduced \|\| storyLed\(root\) \? target :/);
      expect(src, name).toMatch(/const stopStory = onStoryScroll\(/);
      expect(src, name).toMatch(/stopStory\(\);/);
    }
    expect(backdrop).toMatch(/requestFrame\("render", tick\)/);
    expect(backdrop).not.toMatch(/requestAnimationFrame\(tick\)/);
  });
  // V2.1 approved delta: a NEW same-direction gesture is remembered as one step (was: consumed)
  it("a reverse gesture turns the transition round from where it is; a new same-direction one is remembered as one step", () => {
    const req = ch.slice(ch.indexOf("function request("), ch.indexOf("const enabled ="));
    expect(req).toMatch(/if \(moving && dir !== moveDir\) \{[\s\S]*goTo\(chapterToward\(units\(\), dir\), "smooth", undefined, true\)/);
    expect(req).toMatch(/if \(moving \|\| wait > 0\) \{\s*pending = dir;/);
    expect(req).not.toMatch(/source/);
  });
  it("a deliberate action during the first-visit opening ends the hold instead of waiting; the engine and cards stop holding", () => {
    const req = ch.slice(ch.indexOf("function request("), ch.indexOf("const enabled ="));
    expect(req.indexOf("skipIntro()")).toBeLessThan(req.indexOf("const wait = readyAt"));
    expect(ch).toMatch(/root\.dataset\[INTRO_SKIP_ATTR\] = ""/);
    expect(ch).toMatch(/delete root\.dataset\[INTRO_SKIP_ATTR\]/);
    expect(engine).toMatch(/introMs < INTRO\.holdScroll && !introSkipRequested\(root\)/);
    expect(motion).toMatch(/engineIntroMs < INTRO\.holdScroll && !introSkipRequested\(root\)/);
  });
  it("Two Pathways reads its route from samples taken once, not with getPointAtLength() inside the frame", () => {
    const tp = code(read("../v562/two-pathways.ts"));
    expect(tp.match(/getPointAtLength\(/g)).toHaveLength(1); // only inside routeSamples(), called once at start
    expect(tp).toMatch(/const pt = pointOnRoute\(routePts, pr\);/);
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(pointOnRoute(pts, 0)).toEqual({ x: 0, y: 0 });
    expect(pointOnRoute(pts, 0.25)).toEqual({ x: 5, y: 0 });
    expect(pointOnRoute(pts, 0.75)).toEqual({ x: 10, y: 5 });
    expect(pointOnRoute(pts, 2)).toEqual({ x: 10, y: 10 });
  });
});
