// Mobile regression + visual comparison: identical checks and screenshots on the baseline and release builds.
import { chromium } from "/home/claude/repo/src/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [label, url] = process.argv.slice(2);
const OUT = `/home/claude/perf/shots/${label}`;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const res = [];
async function mobile(w, h, reduced) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(3500);
  const r = await page.evaluate(async () => {
    const root = document.querySelector("[data-nw4-root]");
    const sticky = document.querySelector("[data-nw4-sticky]");
    const over = document.documentElement.scrollWidth - window.innerWidth;
    const H = document.documentElement.scrollHeight;
    let frames = 0; const t0 = performance.now(); await new Promise((ok) => { const f = () => { frames++; performance.now() - t0 < 1000 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); });
    window.scrollTo(0, 1500); await new Promise((r) => setTimeout(r, 300));
    const y = window.scrollY;
    return { over, H, stickyPos: sticky ? getComputedStyle(sticky).position : "none", flow: root?.dataset.v54Flow ?? root?.getAttribute("data-nw4-flow") ?? null, scrolled: y, nVisible: !!document.querySelector("[data-nw4-n-path]"), ready: root?.dataset.nw4Ready ?? null };
  });
  const shots = [];
  for (const y of [0, 900, 1800, 2700, 3600, 4500]) { await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(reduced ? 200 : 900); const f = `${OUT}/m${w}-${reduced ? "rm" : "mo"}-${y}.png`; await page.screenshot({ path: f }); shots.push(f); }
  res.push({ kind: "mobile", w, reduced, ...r, errors: errors.length });
  await ctx.close();
}
async function desktop(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(2500);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  const n = 18;
  for (let i = 0; i < n; i++) { const y = Math.round((H - h) * i / (n - 1)); await page.evaluate((y) => window.scrollTo(0, y), y); await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/d${w}-${String(i).padStart(2, "0")}.png` }); }
  res.push({ kind: "desktop", w, H });
  await ctx.close();
}
for (const [w, h] of [[320, 568], [360, 740], [375, 812], [390, 844], [430, 932], [440, 956]]) await mobile(w, h, false);
await mobile(390, 844, true);
for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080], [768, 1024], [1024, 768]]) await desktop(w, h);
await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res.filter((r) => r.kind === "mobile")));
