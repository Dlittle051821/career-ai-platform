import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Platform Enhancement V1.0 — desktop homepage performance locks. Each test pins one measured root cause so it cannot
 * quietly come back: per-frame scrollY reads (forced layout), the header fade variable on <html> (whole-page
 * restyle) and the glow moved with left/top (layout + CLS).
 */
const dir = path.resolve(__dirname);
const read = (f: string) => readFileSync(path.join(dir, f), "utf8");
const root = path.resolve(__dirname, "../../../..");
const fnBody = (src: string, start: RegExp) => {
  const i = src.search(start);
  expect(i, String(start)).toBeGreaterThan(-1);
  let depth = 0;
  for (let k = src.indexOf("{", i); k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}" && --depth === 0) return src.slice(i, k + 1);
  }
  return src.slice(i);
};

describe("desktop opening: no forced layout inside the frame loops", () => {
  it("engine scrollUnits() reads the cached scroll position", () => {
    const body = fnBody(read("engine.ts"), /function scrollUnits\(\)/);
    expect(body).not.toMatch(/window\.scrollY/);
    expect(body).toMatch(/scrollYNow\(\)/);
  });
  it("engine tick() and draw() never read window.scrollY", () => {
    const src = read("engine.ts");
    for (const f of [/function tick\(/, /function draw\(/]) expect(fnBody(src, f)).not.toMatch(/window\.scrollY/);
  });
  it("thought-card loop scrollUnits reads the cache", () => {
    const line = read("motion.ts").split("\n").find((l) => l.includes("const scrollUnits ="));
    expect(line).toBeDefined();
    expect(line).not.toMatch(/window\.scrollY/);
    expect(line).toMatch(/scrollYNow\(\)/);
  });
  it("both loops start and stop the shared scroll tracker", () => {
    for (const f of ["engine.ts", "motion.ts"]) {
      const src = read(f);
      expect(src, f).toMatch(/const stopScrollY = trackScrollY\(\)/);
      expect(src, f).toMatch(/stopScrollY\(\);/);
    }
  });
});

describe("desktop opening: header fade restyles only the header", () => {
  it("setNav writes --nw4-nav on the header elements, not on <html>", () => {
    const src = read("engine.ts");
    const body = src.slice(src.indexOf("const setNav = "), src.indexOf("const setNav = ") + 400);
    expect(body).not.toMatch(/doc\.style\.setProperty\(NAV_VAR/);
    expect(src).toMatch(/querySelectorAll<HTMLElement>\("\.v54-header, body > header"\)/);
  });
  it("every CSS rule that reads --nw4-nav belongs to a header selector", () => {
    for (const f of ["src/components/sections/home/v54/v54.css", "src/components/sections/home/v4/v4-home.css"]) {
      const css = readFileSync(path.join(root, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      const rules = css.split("}").filter((r) => r.includes("var(--nw4-nav"));
      expect(rules.length, f).toBeGreaterThan(0);
      for (const r of rules) {
        const head = r.slice(0, r.lastIndexOf("{"));
        const selector = head.slice(head.lastIndexOf("{") + 1).trim(); // inside @media, the rule's own selector
        expect(selector, `${f}: ${selector}`).toMatch(/header/);
      }
    }
  });
});

describe("desktop opening: glow", () => {
  it("glow moves by transform only", () => {
    const body = fnBody(read("engine.ts"), /function draw\(/);
    expect(body).not.toMatch(/glow\.style\.(left|top)\s*=/);
    expect(body).toMatch(/glow\.style\.transform = `translate\(/);
  });
  it("the hash-pinned homepage component is not modified by this fix", () => {
    // NextwiseV54Home.tsx is pinned by cc24-ux-and-homepage-guard. A preload of the N image was tried and removed
    // (no measurable effect: the request already starts ~25 ms after navigation), so the pin stays intact.
    const src = readFileSync(path.join(root, "src/components/sections/home/v54/NextwiseV54Home.tsx"), "utf8");
    expect(src).not.toMatch(/preload\(/);
  });
});

describe("scroll-y cache", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reads on start and on scroll events only; listener is reference-counted", async () => {
    const listeners = new Map<string, () => void>();
    let y = 120;
    let reads = 0;
    const win = {
      get scrollY() {
        reads++;
        return y;
      },
      addEventListener: (t: string, f: () => void) => listeners.set(t, f),
      removeEventListener: (t: string) => listeners.delete(t),
    };
    vi.stubGlobal("window", win);
    const m = await import("./scroll-y");
    const stopA = m.trackScrollY();
    const stopB = m.trackScrollY();
    expect(m.scrollYNow()).toBe(120);
    const before = reads;
    for (let i = 0; i < 50; i++) m.scrollYNow();
    expect(reads).toBe(before);
    y = 640;
    listeners.get("scroll")!();
    expect(m.scrollYNow()).toBe(640);
    stopA();
    stopA();
    expect(listeners.has("scroll")).toBe(true);
    stopB();
    expect(listeners.has("scroll")).toBe(false);
    y = 9;
    expect(m.refreshScrollY()).toBe(9);
  });
});
