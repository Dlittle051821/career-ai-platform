import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOLD, LAST, TRANS } from "@/lib/home/v4/engine";
import { V54_SCROLL, V54_SPANS, playedUnits, planChapter } from "./chapters";
import { V54_CARDS } from "./config";
import { V54_EXIT_SPAN, V54_HIT_OPACITY, cardFrame, cardsFor } from "./motion";
import { thoughtCardLabel } from "@/components/sections/home/v54/ThoughtCard";

const ROOT = path.resolve(import.meta.dirname, "../../../..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** The approved cloud → destination mapping (Homepage Motion V2.1 report). */
const MAPPING: Record<string, string> = {
  "good-career": "/tools/career-reality-check",
  earn: "/careers",
  salary: "/compare",
  "trust-ai": "/trust",
  grow: "/careers?tag=high_growth",
  "right-path": "/career",
  university: "/universities",
  study: "/courses",
  abroad: "/study-europe",
};

describe("Homepage Motion V2.1 — every thought cloud opens the page that answers it", () => {
  it("each of the nine clouds has exactly the approved destination", () => {
    expect(Object.fromEntries(V54_CARDS.map((c) => [c.id, c.href]))).toEqual(MAPPING);
  });

  it("every destination is an existing page of the site (no invented routes)", () => {
    for (const c of V54_CARDS) {
      const pathname = c.href.split("?")[0]!;
      expect(existsSync(path.join(ROOT, "src/app/(site)", pathname, "page.tsx")), c.href).toBe(true);
    }
    // the high-growth filter is a real catalogue parameter
    expect(read("src/app/(site)/careers/page.tsx")).toMatch(/tag\?: string/);
  });

  it("the link's accessible name says the question, what Nextwise offers and where it goes", () => {
    for (const c of V54_CARDS) {
      const label = thoughtCardLabel(c);
      expect(label).toContain(`${c.lines[0]} ${c.lines[1]}`);
      expect(label).toContain(c.answer);
      expect(label).toMatch(new RegExp(`Opens ${c.destination}\\.$`));
    }
  });

  it("the whole card is the link; decorative layers never take the pointer", () => {
    const card = read("src/components/sections/home/v54/ThoughtCard.tsx");
    expect(card).toMatch(/<Link className="v54-card-link" href=\{card\.href\} prefetch=\{false\} aria-label=\{thoughtCardLabel\(card\)\}/);
    const css = read("src/components/sections/home/v54/v54.css");
    expect(css).toMatch(/\.v54-thoughts\{[^}]*pointer-events:none/);
    expect(css).toMatch(/\.v54-card-link\{position:absolute;inset:0;z-index:2;border-radius:inherit;pointer-events:auto/);
    expect(css).toMatch(/\.v54-card::before\{[^}]*pointer-events:none/);
    expect(css).toMatch(/\.v54-card-link:focus-visible\{outline:2px solid var\(--nw-ocean\)/);
    // the portrait's box lets the pointer through; only his silhouette takes it
    expect(css).toMatch(/\.L0 \.v54-portrait\{pointer-events:none\}/);
    expect(css).toMatch(/\.v54-portrait-hit\{position:absolute;inset:0;pointer-events:auto;clip-path:polygon\(/);
  });

  it("an invisible Career Intelligence panel can no longer cover the hero (it inherits its scene's visibility)", () => {
    const ci = read("src/components/sections/home/v563/career-intelligence.css");
    expect(ci).toMatch(/\.ci-panel\[data-on\] \{ opacity: 1; transform: none; visibility: inherit;/);
    expect(ci).not.toMatch(/\.ci-panel\[data-on\][^}]*visibility: visible/);
  });

  it("a card too faint to see is hidden (not clickable, not in the tab order); the controller sets nothing but '' or hidden", () => {
    const m = code(read("src/lib/home/v54/motion.ts"));
    expect(m).toMatch(/const hide = f\.opacity < V54_HIT_OPACITY;/);
    expect(m).toMatch(/el\.style\.visibility = hide \? "hidden" : "";/);
    expect(m).not.toMatch(/visibility = "visible"/);
    // after the hero exit every card is below the threshold
    for (const mode of ["d", "m"] as const)
      for (const { card, idx } of cardsFor(mode)) expect(cardFrame({ mode, card, idx, ms: 20000, s: V54_EXIT_SPAN[1], reduced: false }).opacity).toBeLessThan(V54_HIT_OPACITY);
  });

  it("hover and focus are listened to per card without React state and removed on cleanup", () => {
    const m = code(read("src/lib/home/v54/motion.ts"));
    for (const ev of ["pointerenter", "pointerleave", "pointerdown", "pointerup", "pointercancel", "focusin", "focusout"]) expect(m).toContain(`["${ev}",`);
    expect(m).toMatch(/for \(const el of els\.values\(\)\) for \(const \[type, fn\] of cardListeners\) el\.addEventListener\(type, fn\);/);
    expect(m).toMatch(/for \(const \[type, fn\] of cardListeners\) el\.removeEventListener\(type, fn\);/);
    expect(read("src/components/sections/home/v54/ThoughtCard.tsx")).not.toMatch(/useState|useEffect|onMouse|onPointer/);
  });

  it("a hovered / focused card rises to the top of its own depth group — never above the portrait if it is behind him", () => {
    const m = code(read("src/lib/home/v54/motion.ts"));
    expect(m).toMatch(/el\.style\.zIndex = String\(f\.front \? \(lifted \? 29 : 20 \+ Math\.round\(\(f\.z \+ 1\) \* 4\)\) : lifted \? 9 : 2 \+ Math\.round\(\(f\.z \+ 1\) \* 3\)\);/);
    // behind-group max (2 + 6 = 8) < lifted 9 < portrait 10 < front group (20…28) < lifted 29 < headline text 30
    const css = read("src/components/sections/home/v54/v54.css");
    expect(css).toMatch(/\.L0 \.a:not\(\.v54-portrait\)\{z-index:30\}/);
  });
});

describe("Homepage Motion V2.1 — transitions", () => {
  it("every adjacent move is one N transition: the hero's move no longer crosses a separate choreography", () => {
    const hero = planChapter(V54_SPANS[0]!.rest, 1);
    expect(hero.start).toBe(HOLD[0]);
    expect(hero.end - hero.start).toBeCloseTo(TRANS, 9);
    expect(hero.durationMs).toBeCloseTo(480, 0);
    // V2.0 for the record: the hero move covered 0.03 → 1.5 units at 1150 / 0.95 ms per unit (≈ 1.78 s)
    expect(((1.5 - 0.03) * 1150) / 0.95).toBeGreaterThan(1700);
  });

  it("still holds inside a long jump are crossed briskly; the transitions keep their full time", () => {
    // (the step into Trust, k = 4, also plays the statement's fill, which counts at holdWeight)
    for (let k = 0; k < LAST; k++)
      if (k !== 4) expect(playedUnits(V54_SPANS[k]!.hi, V54_SPANS[k + 1]!.lo)).toBeCloseTo(V54_SPANS[k + 1]!.lo - V54_SPANS[k]!.hi, 9);
    const intoTrust = V54_SPANS[5]!.lo - V54_SPANS[4]!.hi;
    expect(playedUnits(V54_SPANS[4]!.hi, V54_SPANS[5]!.lo)).toBeCloseTo(TRANS + (intoTrust - TRANS) * V54_SCROLL.holdWeight, 9);
    const far = planChapter(V54_SPANS[0]!.rest, LAST);
    expect(far.durationMs).toBe(V54_SCROLL.maxMs);
  });

  it("a move never steps backwards on its first frame (frame timestamps can precede the gesture)", () => {
    const ch = code(read("src/lib/home/v54/chapters.ts"));
    expect(ch).toMatch(/t0 = Math\.min\(t0, now - FRAME_MS\);/);
    expect(ch).toMatch(/const p = clamp\(\(now - t0\) \/ plan\.durationMs, 0, 1\);/);
  });
});
