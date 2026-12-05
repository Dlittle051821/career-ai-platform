import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HEADER_GEOMETRY_SCRIPT } from "@/lib/navigation/header-geometry";
import { createStableHeight } from "./stable-viewport";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const engine = read("src/lib/home/v54/engine.ts");
const chapters = read("src/lib/home/v54/chapters.ts");

describe("Mobile V1.2 — the story's size ignores a phone browser's bars", () => {
  it("grows to the tallest viewport seen at a width and never shrinks back (bars hide, then return)", () => {
    const s = createStableHeight();
    expect(s.read(440, 735)).toBe(735); // bars showing
    expect(s.read(440, 956)).toBe(956); // bars hidden
    expect(s.read(440, 735)).toBe(956); // bars return: no rescale
    expect(s.read(440, 820)).toBe(956);
  });
  it("starts again when the width changes (rotation)", () => {
    const s = createStableHeight();
    s.read(440, 956);
    expect(s.read(956, 380)).toBe(380);
    expect(s.read(440, 735)).toBe(735);
  });
  it("is applied on coarse pointers only, so desktop keeps measuring the sticky element", () => {
    expect(engine).toContain("const probe = isCoarsePointer() ? createViewportProbe(root) : null;");
    expect(engine).toContain("let sh = sticky.clientHeight || window.innerHeight;");
    expect(engine).toContain("sh = stable.read(vw, probe.measure());");
  });
  it("never disables pinch zoom or hides overflow to mask the problem", () => {
    for (const f of ["src/app/(site)/layout.tsx", "src/components/sections/home/v54/mobile-v1.css"]) {
      const src = read(f);
      expect(src).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1\b/);
    }
    expect(read("src/components/sections/home/v54/mobile-v1.css")).not.toMatch(/overflow-x:\s*hidden/);
  });
  it("a bar-only resize does not move the scroll position", () => {
    expect(chapters).toContain("if (vh === before && Math.abs(top - beforeTop) < 1) return;");
  });
  it("the header follows the same rule on every page (coarse pointers keep the tallest height per width)", () => {
    const run = (coarse: boolean, sizes: [number, number][]) => {
      const props = new Map<string, string>();
      const listeners: (() => void)[] = [];
      const doc = { documentElement: { clientWidth: 0, style: { setProperty: (k: string, v: string) => props.set(k, String(v)) }, setAttribute: () => {} } };
      const win: Record<string, unknown> = { matchMedia: () => ({ matches: coarse }) };
      const state = { w: sizes[0]![0], h: sizes[0]![1] };
      const src = HEADER_GEOMETRY_SCRIPT.replace(/innerWidth/g, "S.w").replace(/innerHeight/g, "S.h");
      new Function("document", "window", "S", "addEventListener", src)(doc, win, state, (_: string, fn: () => void) => listeners.push(fn));
      const zs = [props.get("--nwh-z")];
      for (const [w, h] of sizes.slice(1)) {
        state.w = w;
        state.h = h;
        listeners.forEach((fn) => fn());
        zs.push(props.get("--nwh-z"));
      }
      return zs;
    };
    const phone = run(true, [[440, 956], [440, 735], [440, 956]]);
    expect(phone[1]).toBe(phone[0]); // bars return: header scale unchanged
    const desktop = run(false, [[1440, 900], [1440, 600], [1440, 900]]);
    expect(desktop[1]).not.toBe(desktop[0]); // desktop still follows the window
    expect(desktop[2]).toBe(desktop[0]);
  });
});

describe("Mobile V1.2 — reduced motion shows one scene at a time", () => {
  it("the incoming scene appears and the outgoing scene leaves at the same half-way point", () => {
    expect(engine).toContain("if (pr < 0.5) visible = false;");
    expect(engine).toContain("if (reduced && j < LAST && t >= j + 0.5) visible = false;");
    expect(engine).not.toContain("opacity = String(win(pr, 0.3, 0.7));");
  });
  it("scene copy is never half-faded and the N is steady", () => {
    expect(engine).toContain("o = t >= it.sec - 0.5 ? 1 : 0;");
    expect(engine).not.toContain("clamp(Math.abs(qq - 0.5) * 2.4)");
  });
  it("a finger scroll is not followed by a jump", () => {
    const i = chapters.indexOf("if (!Number.isNaN(gestureFrom) && mql.matches) {");
    expect(i).toBeGreaterThan(0);
    const block = chapters.slice(i, i + 420);
    expect(block).toContain("return setCurrent(");
    expect(block).not.toContain("goTo(");
    expect(block).not.toContain("jump(");
  });
  it("the controller still never listens to touchmove and keeps its touch listeners passive", () => {
    expect(chapters).not.toContain('"touchmove"');
    expect(chapters).toContain('window.addEventListener("touchstart", onTouchStart, { passive: true });');
    expect(chapters).toContain('window.addEventListener("touchend", onTouchEnd, { passive: true });');
  });
});
