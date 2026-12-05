import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { revealScrollLeft } from "./chip-scroll";
import { INTRO } from "./engine";
import { V54_OPENING, V54_OPENING_REAL_MS, openingClock, openingRealMs } from "./opening";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

describe("Mobile V1.1 — shortened opening", () => {
  it("starts with no blank lead-in: the N begins forming within 150 ms of the clock starting", () => {
    expect(openingClock(0)).toBe(V54_OPENING.lead);
    expect(openingRealMs(INTRO.draw[0])).toBeLessThanOrEqual(150);
  });
  it("reveals the N in 500–900 ms", () => {
    const reveal = openingRealMs(INTRO.draw[1]) - openingRealMs(INTRO.draw[0]);
    expect(reveal).toBeGreaterThanOrEqual(500);
    expect(reveal).toBeLessThanOrEqual(900);
  });
  it("brings in the portrait, headline, copy and buttons before the N has finished", () => {
    const nDone = openingRealMs(INTRO.draw[1]);
    expect(openingRealMs(INTRO.photo[0])).toBeLessThan(nDone);
    expect(openingRealMs(INTRO.headline[0])).toBeLessThan(nDone);
    const hero = read("src/components/sections/home/v54/NextwiseV54Hero.tsx");
    const starts = [...hero.matchAll(/data-intro="(\d+)"/g)].map((m) => Number(m[1]));
    expect(starts.length).toBe(3);
    for (const s of starts) expect(openingRealMs(s)).toBeLessThan(nDone);
  });
  it("completes the whole opening in 1.2–1.8 s and never holds scroll longer than that", () => {
    const end = Math.max(openingRealMs(INTRO.glide[1]), openingRealMs(2150 + 800), openingRealMs(INTRO.nav[1]));
    expect(end).toBeGreaterThanOrEqual(1000);
    expect(end).toBeLessThanOrEqual(1800);
    expect(openingRealMs(INTRO.holdScroll)).toBeLessThanOrEqual(1800);
  });
  it("is continuous, monotonic and runs at real time after the opening (later motion keeps its speed)", () => {
    let prev = openingClock(0);
    for (let t = 1; t <= 4000; t++) {
      const v = openingClock(t);
      expect(v).toBeGreaterThan(prev);
      expect(v - prev).toBeLessThanOrEqual(V54_OPENING.rate + 1e-9);
      prev = v;
    }
    expect(openingClock(V54_OPENING_REAL_MS + 1000) - openingClock(V54_OPENING_REAL_MS)).toBeCloseTo(1000, 6);
    for (const tl of [500, 1500, 3400, 3600, 3800, 5000]) expect(openingClock(openingRealMs(tl))).toBeCloseTo(tl, 4);
  });
  it("leaves reduced motion alone: both controllers still short-circuit on `reduced`", () => {
    expect(read("src/lib/home/v54/engine.ts")).toContain("const drawP = reduced ? 1 :");
  });
});

describe("Mobile V1.1 — Study in Europe country row", () => {
  const css = read("src/components/sections/home/v54/mobile-v1.css");
  it("is a native horizontal scroller on the phone stage only", () => {
    expect(css).toMatch(/\.nw4\.nw54 \.m \.a-chips \.dchips\{[^}]*overflow-x:auto/);
    expect(css).not.toMatch(/\.nw4\.nw54 \.d [^{]*dchips/);
    expect(css).not.toContain("touch-action");
  });
  it("renders all six destinations from the existing data", () => {
    const home = read("src/components/sections/home/v54/NextwiseV54Home.tsx");
    expect(home).toContain('<div className="dchips" role="tablist" aria-label="Destinations">');
    expect(home.match(/V4_DESTINATIONS\.map/g)?.length).toBeGreaterThanOrEqual(3);
  });
  it("scrolls a chosen chip into view without overshooting either end", () => {
    // 350 px view, 503 px of chips → 153 px of scroll
    expect(revealScrollLeft(0, 350, 341, 75, 153)).toBe(94); // Sweden, half hidden → fully shown with a margin
    expect(revealScrollLeft(0, 350, 422, 81, 153)).toBe(153); // Denmark → clamps to the end
    expect(revealScrollLeft(153, 350, 0, 82, 153)).toBe(0); // Germany from the far end → back to the start
    expect(revealScrollLeft(40, 350, 161, 101, 153)).toBe(40); // already visible → untouched
  });
  it("never scrolls the page when selecting (row scrollLeft only)", () => {
    const src = read("src/lib/home/v54/chip-scroll.ts");
    expect(src).not.toContain("scrollIntoView");
    expect(src).not.toContain("window.scroll");
  });
});

describe("Mobile V1.1 — one shared N", () => {
  it("the animated N, the app icon and the favicon set all come from the shared brand icon", () => {
    const home = read("src/components/sections/home/v54/NextwiseV54Home.tsx");
    expect(home.match(/href=\{BRAND_LOGO\.icon\}/g)?.length).toBe(2);
    expect(read("src/config/site.ts")).toContain('icon: "/brand/nextwise-icon.png"');
  });
});
