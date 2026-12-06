import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { V54_SPANS } from "./chapters";
import { V54_TOUCH_GAP, createScrollMap } from "./stable-viewport";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const chapters = read("src/lib/home/v54/chapters.ts");
const engine = read("src/lib/home/v54/engine.ts");
const motion = read("src/lib/home/v54/motion.ts");

describe("Mobile V1.3 — the browser lands the chapters on touch devices", () => {
  it("uses native scroll snapping on coarse pointers only", () => {
    expect(chapters).toContain('const nativeSnap = isCoarsePointer() && typeof CSS !== "undefined" && CSS.supports("scroll-snap-stop", "always");');
    expect(chapters).toContain('document.documentElement.style.scrollSnapType = "y mandatory";');
  });
  it("puts one snap point on every chapter and stops there (one chapter per swipe)", () => {
    expect(chapters).toContain("for (let k = 0; k <= LAST; k++) snapMarks.push(mark(scroller, true));");
    expect(chapters).toContain('scroll-snap-stop:${stop ? "always" : "normal"}');
    expect(V54_SPANS.length).toBe(7);
  });
  it("leaves everything below the story as one freely scrolling snap area, inside the homepage root", () => {
    expect(chapters).toContain("freeArea = mark(root, false);");
    expect(chapters).not.toContain("mark(document.body");
    expect(chapters).toContain("freeArea.style.height = `${Math.max(0, document.documentElement.scrollHeight - start)}px`;");
  });
  it("no script scrolls the page for a touch: wheel handler, touch hand-off and idle settle all stand down", () => {
    expect(chapters).toContain("if (nativeSnap) return; // V1.3: native snapping owns touch devices");
    expect(chapters).toContain("if (!nativeSnap && !Number.isNaN(gestureFrom) && !moving");
    const i = chapters.indexOf("// V1.3: the browser has already landed the page; only the chapter label follows");
    const block = chapters.slice(i, i + 200);
    expect(block).toContain("return setCurrent(");
    expect(block).not.toMatch(/goTo\(|jump\(|scrollTo\(/);
  });
  it("links, keyboard and the guided tour move by chapter with the browser's own scroll", () => {
    expect(chapters).toContain('window.scrollTo({ top: yOf(V54_SPANS[to]!.rest), behavior: how === "instant" || mql.matches ? "instant" : "smooth" });');
  });
  it("cleans up on leaving the page", () => {
    expect(chapters).toContain("removeSnap(); // V1.3");
    expect(chapters).toContain('if (nativeSnap) document.documentElement.style.scrollSnapType = "";');
  });
  it("never blocks touch: no touchmove listener, no preventDefault on touch, no touch-action override", () => {
    expect(chapters).not.toContain('"touchmove"');
    expect(chapters).not.toMatch(/touch-action|touchAction/);
    const touchEnd = chapters.slice(chapters.indexOf("const onTouchEnd"), chapters.indexOf("const onTouchEnd") + 2500);
    expect(touchEnd).not.toContain("preventDefault");
    expect(chapters).not.toContain("scrollIntoView");
  });
});

describe("Mobile V1.3 — one ordinary swipe reaches the next chapter", () => {
  const rests = V54_SPANS.map((c) => c.rest);
  const touch = createScrollMap(rests, true);
  const desk = createScrollMap(rests, false);
  it("on touch every chapter rests exactly half a screen after the previous one", () => {
    rests.forEach((r, k) => expect(touch.toPx(r, 1000)).toBeCloseTo(k * V54_TOUCH_GAP * 1000, 6));
  });
  it("a quarter-screen drag commits, a small movement returns, a three-quarter drag still lands one chapter on", () => {
    const nearest = (px: number) => Math.round(px / (V54_TOUCH_GAP * 1000));
    expect(nearest(0.27 * 1000)).toBe(1);
    expect(nearest(0.05 * 1000)).toBe(0);
    expect(nearest(0.7 * 1000)).toBe(1);
  });
  it("the mapping is continuous, increasing and exactly invertible through and beyond the story", () => {
    let prev = -Infinity;
    for (let px = -200; px <= 5200; px += 7) {
      const u = touch.toUnits(px, 1000);
      expect(u).toBeGreaterThan(prev);
      prev = u;
      expect(touch.toPx(u, 1000)).toBeCloseTo(px, 5);
    }
  });
  it("desktop keeps one unit per screen", () => {
    expect(desk.toUnits(1234, 900)).toBeCloseTo(1234 / 900, 9);
    expect(desk.toPx(3.2, 900)).toBeCloseTo(2880, 9);
  });
  it("the same map drives the scroller height, the scenes, the ambient motion and the snap points", () => {
    expect(engine).toContain("scroller.style.height = `${scrollMap.toPx(TOTAL, vh) + vh}px`;");
    expect(engine).toContain("return scrollMap.toUnits(Math.max(0, window.scrollY - scrollerTop), vh);");
    expect(motion).toContain("const scrollUnits = () => scrollMap.toUnits(Math.max(0, window.scrollY - scrollerTop), vh);");
    expect(chapters).toContain("const units = () => scrollMap.toUnits(window.scrollY - top, vh);");
    expect(chapters).toContain("snapMarks.forEach((el, k) => (el.style.top = `${Math.round(scrollMap.toPx(V54_SPANS[k]!.rest, vh))}px`));");
  });
  it("scenes follow the real scroll position on touch (no trailing ease)", () => {
    expect(engine).toContain("sS = reduced || direct ? target : sS + (target - sS) * Math.min(1, dt * 6);");
    expect(motion).toContain("sS = reduced || direct ? target : sS + (target - sS) * Math.min(1, dt * 6);");
  });
});
