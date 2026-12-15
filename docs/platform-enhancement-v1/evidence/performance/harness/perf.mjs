// Desktop homepage opening measurements (headless Chrome via Playwright + CDP).
// Usage: node perf.mjs <label> <url> <width> <height> <cold|warm> <runs> [cpu=1] [net=none|slow]
import { chromium } from "/home/claude/repo/src/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [label, url, W, H, mode, runs, cpu = "1", net = "none"] = process.argv.slice(2);
const INIT = () => {
  const t0 = performance.timeOrigin;
  const m = (window.__perf = { frames: [], nStart: null, navSeen: false, settled: null, cls: 0, loaf: [], lt: [] });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) m.loaf.push({ start: e.startTime, dur: e.duration, forced: e.scripts.reduce((a, s) => a + (s.forcedStyleAndLayoutDuration || 0), 0), script: e.scripts.reduce((a, s) => a + s.duration, 0) }); }).observe({ type: "long-animation-frame", buffered: true }); } catch {}
  new PerformanceObserver((l) => { for (const e of l.getEntries()) m.lt.push({ start: e.startTime, dur: e.duration }); }).observe({ type: "longtask", buffered: true });
  const navVar = () => document.documentElement.style.getPropertyValue("--nw4-nav") || [...document.querySelectorAll(".v54-header, body > header")].map((e) => e.style.getPropertyValue("--nw4-nav")).join("");
  const loop = (ts) => {
    m.frames.push(ts);
    const p = document.querySelector("[data-nw4-n-path]");
    if (m.nStart === null && p && p.style.opacity === "1") m.nStart = ts;
    const v = navVar();
    if (v) m.navSeen = true;
    else if (m.navSeen && m.settled === null) m.settled = ts;
    if (ts < 6000) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
};
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-first-run", "--enable-blink-features=LongAnimationFrameTiming"] });
const out = [];
for (let r = 0; r < Number(runs); r++) {
  const ctx = await browser.newContext({ viewport: { width: Number(W), height: Number(H) }, deviceScaleFactor: 1 });
  // warm = HTTP cache primed by an earlier visit, then a NEW tab (fresh sessionStorage, so the opening plays)
  if (mode === "warm") { const p0 = await ctx.newPage(); await p0.goto(url, { waitUntil: "load" }); await p0.waitForTimeout(2500); await p0.close(); }
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const cdp = await ctx.newCDPSession(page);
  if (cpu !== "1") await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(cpu) });
  if (net === "slow") { await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 }); }
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(6500);
  const res = await page.evaluate(() => {
    const m = window.__perf;
    const paint = Object.fromEntries(performance.getEntriesByType("paint").map((e) => [e.name, e.startTime]));
    const lcpE = performance.getEntriesByType("largest-contentful-paint");
    const icon = performance.getEntriesByType("resource").find((e) => e.name.includes("nextwise-icon"));
    const js = performance.getEntriesByType("resource").filter((e) => /\.js(\?|$)/.test(e.name));
    return { m, fcp: paint["first-contentful-paint"] ?? null, lcp: lcpE.length ? lcpE[lcpE.length - 1].startTime : null,
      iconStart: icon ? icon.startTime : null, jsBytes: js.reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0), jsCount: js.length };
  });
  const lcpObs = await page.evaluate(() => new Promise((ok) => new PerformanceObserver((l) => { const e = l.getEntries(); ok(e.length ? e[e.length - 1].startTime : null); }).observe({ type: "largest-contentful-paint", buffered: true })));
  const { m } = res;
  const s0 = m.nStart ?? 0, s1 = (m.settled ?? s0 + 1500);
  const iv = []; for (let i = 1; i < m.frames.length; i++) if (m.frames[i] >= s0 && m.frames[i] <= s1) iv.push(m.frames[i] - m.frames[i - 1]);
  const win = (e) => e.start < 3500;
  out.push({ label, W, H, mode, cpu, net, run: r, fcp: res.fcp, lcp: lcpObs ?? res.lcp, nStart: m.nStart, settled: m.settled, cls: m.cls,
    loafForced: m.loaf.filter(win).reduce((a, e) => a + e.forced, 0), loafScript: m.loaf.filter(win).reduce((a, e) => a + e.script, 0), loafCount: m.loaf.filter(win).length,
    longTasks: m.lt.filter(win).length, longTaskMs: m.lt.filter(win).reduce((a, e) => a + e.dur, 0),
    frameP50: pct(iv, 0.5), frameP95: pct(iv, 0.95), frames: iv.length, iconStart: res.iconStart, jsBytes: res.jsBytes, jsCount: res.jsCount });
  await ctx.close();
}
await browser.close();
for (const o of out) fs.appendFileSync("/home/claude/perf/matrix.jsonl", JSON.stringify(o) + "\n");
console.log(JSON.stringify(out.map((o) => [o.nStart?.toFixed(0), o.settled?.toFixed(0), o.cls.toFixed(4), o.loafForced.toFixed(0)])));
