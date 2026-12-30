import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { V54_SCROLL, easeFromVelocity, easeInOutCubic, planChapter, releaseVelocity, touchIntent } from "./chapters";

const SRC = path.resolve(import.meta.dirname, "../../..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("Mobile Experience V1 — touch hand-off curve", () => {
  it("starts at 0, ends at 1 and arrives at rest for any lead", () => {
    for (const lead of [0, 0.5, 1, 1.8, V54_SCROLL.touchMaxLead]) {
      expect(easeFromVelocity(0, lead)).toBe(0);
      expect(easeFromVelocity(1, lead)).toBeCloseTo(1, 10);
      expect((easeFromVelocity(1, lead) - easeFromVelocity(0.999, lead)) / 0.001).toBeLessThan(0.01);
    }
  });

  it("starts at the finger's speed: the opening slope equals the lead", () => {
    for (const lead of [0, 0.7, 1.5, 2.4]) expect(easeFromVelocity(0.001, lead) / 0.001).toBeCloseTo(lead, 1);
  });

  it("never runs backwards and never overshoots, up to the capped lead", () => {
    for (const lead of [0, 1, 2, V54_SCROLL.touchMaxLead, 3]) {
      let prev = 0;
      for (let i = 1; i <= 200; i++) {
        const v = easeFromVelocity(i / 200, lead);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
        expect(v).toBeLessThanOrEqual(1 + 1e-9);
        prev = v;
      }
    }
    expect(V54_SCROLL.touchMaxLead).toBeLessThanOrEqual(3);
  });

  it("clamps a lead outside 0–3 instead of producing an overshoot", () => {
    expect(easeFromVelocity(0.5, 9)).toBe(easeFromVelocity(0.5, 3));
    expect(easeFromVelocity(0.5, -4)).toBe(easeFromVelocity(0.5, 0));
  });

  it("from a standstill it is a plain symmetric ease (smoothstep)", () => {
    expect(easeFromVelocity(0.5, 0)).toBeCloseTo(0.5, 10);
    expect(easeFromVelocity(0.25, 0)).toBeCloseTo(1 - easeFromVelocity(0.75, 0), 10);
  });
});

describe("Mobile Experience V1 — page speed at release", () => {
  it("is positive when the page is moving down the story and negative when moving up", () => {
    expect(releaseVelocity([{ t: 0, y: 500 }, { t: 50, y: 600 }], 50)).toBeCloseTo(2, 5);
    expect(releaseVelocity([{ t: 0, y: 400 }, { t: 50, y: 300 }], 50)).toBeCloseTo(-2, 5);
  });

  it("uses only the last 100 ms, so an early fast drag followed by a pause counts as slow", () => {
    const samples = [{ t: 0, y: 400 }, { t: 40, y: 700 }, { t: 400, y: 702 }, { t: 460, y: 703 }];
    expect(Math.abs(releaseVelocity(samples, 460))).toBeLessThan(0.05);
  });

  it("is 0 when there is nothing reliable to measure", () => {
    expect(releaseVelocity([], 10)).toBe(0);
    expect(releaseVelocity([{ t: 0, y: 5 }], 10)).toBe(0);
    expect(releaseVelocity([{ t: 0, y: 5 }, { t: 2, y: 400 }], 2)).toBe(0);
    expect(releaseVelocity([{ t: 0, y: 600 }, { t: 50, y: 500 }], 5000)).toBe(0);
  });
});

describe("Mobile Experience V1 — what a lifted finger means", () => {
  it("a swipe past the commit distance completes in its direction", () => {
    expect(touchIntent(V54_SCROLL.commitUnits + 0.01, 0)).toBe(1);
    expect(touchIntent(-(V54_SCROLL.commitUnits + 0.01), 0)).toBe(-1);
  });

  it("a short but quick flick completes too", () => {
    expect(touchIntent(0.05, 0.002)).toBe(1); // 0.05 + 0.002 × 140 = 0.33 viewport heights
    expect(touchIntent(-0.05, -0.002)).toBe(-1);
  });

  it("a small slow nudge does not commit (the existing settle returns it)", () => {
    expect(touchIntent(0.04, 0)).toBe(0);
    expect(touchIntent(0.04, 0.0002)).toBe(0);
    expect(touchIntent(0, 0)).toBe(0);
  });

  it("a flick against the direction the story moved is not a commit", () => {
    expect(touchIntent(0.2, -0.004)).toBe(0);
  });
});

describe("Mobile Experience V1 — desktop input is untouched", () => {
  const src = code(read("lib/home/v54/chapters.ts"));

  // UX V2.0 approved delta: wheel, keys, links and the settle now start at V54_SCROLL.intentLead x the average speed
  // (easeFromVelocity) instead of the ease-in-out cubic, which barely moved in its first 100 ms; see uxv2-motion.test.ts.
  it("only a lifted finger passes a velocity; wheel, keys, links and the settle use the fixed intent lead", () => {
    expect(src.match(/goTo\([^)]*,\s*"smooth",\s*velocity\)/g)).toHaveLength(1);
    expect(src).toMatch(/\? V54_SCROLL\.reverseLead\s*: V54_SCROLL\.intentLead/);
    const touchEnd = src.slice(src.indexOf("const onTouchEnd"), src.indexOf("const onPointerDown"));
    expect(touchEnd).toContain('goTo(to, "smooth", velocity)');
    expect(src).toContain("lead === null ? easeInOutCubic(p) : easeFromVelocity(p, lead)");
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625, 10);
  });

  // Homepage Motion V2.1 approved delta: msPerUnit 480/0.95 (was 1150/0.95), minMs 360 (was 650), maxMs 1100 (was 2000);
  // the touch and gesture constants are unchanged
  it("the approved timing constants (V2.1 durations; touch and gesture constants unchanged)", () => {
    expect(V54_SCROLL.msPerUnit).toBeCloseTo(480 / 0.95, 6);
    expect([V54_SCROLL.minMs, V54_SCROLL.maxMs, V54_SCROLL.settleMs, V54_SCROLL.commitUnits, V54_SCROLL.gestureGapMs, V54_SCROLL.intentPx]).toEqual([360, 1100, 160, 0.12, 200, 30]);
    const plan = planChapter(0, 1);
    expect(plan.durationMs).toBeGreaterThanOrEqual(360);
    expect(plan.durationMs).toBeLessThanOrEqual(550);
  });

  it("the hand-off stands aside for reduced motion, form fields, the page below the story and a second finger", () => {
    const touchEnd = src.slice(src.indexOf("const onTouchEnd"), src.indexOf("const onPointerDown"));
    for (const needle of ["!mql.matches", "!editing()", "inStory(s)", "leavingStory", "e.touches.length > 0", "schedule();"]) expect(touchEnd).toContain(needle);
  });

  it("the controller still never listens to finger movement; touch listeners stay passive", () => {
    expect(src).not.toMatch(/touchmove/);
    expect(src).toContain('window.addEventListener("touchstart", onTouchStart, { passive: true })');
    expect(src).toContain('window.addEventListener("touchend", onTouchEnd, { passive: true })');
    expect(src.slice(src.indexOf("const onTouchStart"), src.indexOf("const onPointerDown"))).not.toContain("preventDefault");
  });

  it("the Study Abroad card fix is written for the portrait stage only", () => {
    const block = read("components/sections/home/v54/mobile-v1.css");
    const selectors = [...block.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim());
    expect(selectors.length).toBeGreaterThan(0);
    const portraitOnly = /^\.nw4\.nw54 \.m /;
    const phoneMediaQuery = /^@media \(max-width: 699\.98px\), \(max-aspect-ratio: 86\/100\)$/;
    const insidePhoneQuery = /^\.nw4\.nw54\[data-v54-state="intro"\] /;
    for (const sel of selectors) expect(portraitOnly.test(sel) || phoneMediaQuery.test(sel) || insidePhoneQuery.test(sel), sel).toBe(true);
    // the one rule that is not under `.m` sits inside the phone media query, so a desktop viewport never matches it
    expect(block.indexOf("@media (max-width: 699.98px), (max-aspect-ratio: 86/100)")).toBeLessThan(block.indexOf('[data-v54-state="intro"]'));
    expect(block).not.toContain("!important");
  });
});
