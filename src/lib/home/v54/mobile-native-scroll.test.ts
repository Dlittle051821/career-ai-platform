import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { V54_FLOW_QUERY } from "./flow";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
const css = read("src/components/sections/home/v54/mobile-flow.css");
const flow = read("src/lib/home/v54/flow.ts");
const engine = read("src/lib/home/v54/engine.ts");
const motion = read("src/lib/home/v54/motion.ts");
const starter = read("src/components/sections/home/v54/V54Motion.tsx");

describe("Mobile native scroll — the phone homepage is ordinary sections", () => {
  it("starts on the portrait stage only, and never together with the cinematic controllers", () => {
    expect(V54_FLOW_QUERY).toBe("(max-width: 699.98px), (max-aspect-ratio: 86/100)");
    const i = starter.indexOf("if (portrait.matches && !capture) {");
    const j = starter.indexOf("let chapters: V54ChapterController | null = null;");
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    const branch = starter.slice(i, j);
    expect(branch).toContain('root.dataset.v54Flow = "";');
    expect(branch).toContain("startFlow(root)");
    expect(branch).not.toContain("startChapters(");
    expect(branch).not.toContain("startBackdrop(");
    expect(branch).not.toContain("startTour(");
    expect(branch).toContain("return () => {");
  });
  it("nothing is pinned, snapped or sized from the viewport height", () => {
    expect(css).toContain(".nw4.nw54[data-v54-flow] .nw4-sticky{position:static;height:auto;display:block;overflow:visible}");
    expect(css).toContain(".nw4.nw54[data-v54-flow] .nw4-scroller{height:auto!important}");
    expect(css).not.toMatch(/scroll-snap/);
    expect(css).not.toMatch(/\d(vh|svh|dvh|lvh)\b/);
    expect(css).not.toMatch(/position:\s*sticky/);
    expect(css).not.toMatch(/touch-action/);
    expect(css).not.toMatch(/overflow(-x)?:\s*hidden/);
  });
  it("every rule is scoped to the native-scroll attribute, so desktop cannot match", () => {
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/@media[^{]+\{/g, "")
      .replace(/@keyframes[^{]+\{[^}]*\{[^}]*\}[^}]*\{[^}]*\}\s*\}/g, "")
      .split("}")
      .map((r) => r.split("{")[0]!.trim())
      .filter(Boolean)
      .flatMap((s) => s.split(",").map((x) => x.trim()));
    expect(selectors.length).toBeGreaterThan(10);
    for (const s of selectors) expect(s.startsWith(".nw4.nw54[data-v54-flow]")).toBe(true);
  });
  it("no script moves the page while the visitor scrolls", () => {
    expect(flow).not.toContain('"touchmove"');
    expect(flow).not.toContain("preventDefault");
    expect(flow).not.toContain("scrollIntoView");
    // the only scrollTo calls: the tour button, in-page links, and returning to the saved place
    expect(flow.match(/window\.scrollTo\(/g)?.length).toBe(2);
    expect(engine).toContain("if (!flow) wake(); // native scroll: nothing is drawn from the scroll position");
    expect(motion).toContain("if (!flow) wake();");
    expect(engine).toContain("if (flow) return; // native scroll: the browser already brings a focused control into view; the page is not moved");
  });
  it("is sized from the width alone (browser bars cannot resize it)", () => {
    expect(engine).toContain("if (vw === lastLayoutW) return;");
    expect(engine).toContain("const z = vw <= 600 ? vw / W : Math.min(vw / W, sh / H);");
  });
  it("each section appears once and can never be left hidden", () => {
    expect(flow).toContain("reveal?.unobserve(e.target);");
    expect(css).toContain(".nw4.nw54[data-v54-flow][data-v54-flow-io] .nw4-layer:not([data-in]){opacity:0!important;translate:0 14px}");
    expect(flow).toContain('if (typeof IntersectionObserver === "undefined") {');
    expect(css).toMatch(/transition:opacity \.28s ease-out,translate \.28s ease-out/);
  });
  it("runs no animation loop: the scenes are drawn once at rest and the question cards hold their frame", () => {
    expect(engine).toContain("if (flow) return drawFlow();");
    expect(engine).toContain("if (flow) introDone = true; // native scroll: no timed opening to run");
    expect(motion).toContain("raf = 0; // native scroll: one frame per layout, no running loop");
    expect(motion).toContain("let reduced = mql.matches || flow;");
  });
  it("respects reduced motion", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce){");
    expect(flow).toContain('behavior: reduced.matches ? "instant" : "smooth"');
  });
  it("a tab switch is drawn even when it completes at once (reduced motion)", () => {
    expect(engine).toContain("dirty = true; // with reduced motion the switch completes at once: it still has to be drawn");
  });
  it("cleans up everything it adds", () => {
    expect(flow).toContain("reveal?.disconnect();");
    expect(flow).toContain('window.removeEventListener("scroll", onScroll);');
    expect(engine).toContain("flowMarks.forEach((el) => el.remove());");
  });
});
