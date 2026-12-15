// Chromium trace of the opening: style recalculation (UpdateLayoutTree), layout, and rAF script during the first 2.5 s.
import { chromium } from "/home/claude/repo/src/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [label, url, runs = "3"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const out = [];
for (let r = 0; r < Number(runs); r++) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p0 = await ctx.newPage(); await p0.goto(url, { waitUntil: "load" }); await p0.waitForTimeout(2000); await p0.close();
  const page = await ctx.newPage();
  await browser.startTracing(page, { categories: ["devtools.timeline", "blink"] });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const buf = await browser.stopTracing();
  const ev = JSON.parse(buf.toString()).traceEvents;
  const nav = ev.find((e) => e.name === "navigationStart" || e.name === "NavigationStartToFirstFrame")?.ts ?? Math.min(...ev.filter((e) => e.ts).map((e) => e.ts));
  const win = (e) => e.ph === "X" && e.ts >= nav && e.ts <= nav + 3.5e6;
  const sum = (n) => ev.filter((e) => e.name === n && win(e)).reduce((a, e) => a + (e.dur ?? 0), 0) / 1000;
  const style = ev.filter((e) => e.name === "UpdateLayoutTree" && win(e));
  const big = style.filter((e) => (e.args?.elementCount ?? 0) > 1000);
  out.push({ label, style: sum("UpdateLayoutTree"), styleCount: style.length, wholePage: big.length, wholePageMs: big.reduce((a, e) => a + e.dur, 0) / 1000, layout: sum("Layout"), raf: sum("FireAnimationFrame"), paint: sum("Paint") });
  await ctx.close();
}
await browser.close();
for (const o of out) fs.appendFileSync("/home/claude/perf/trace.jsonl", JSON.stringify(o) + "\n");
console.log(JSON.stringify(out));
