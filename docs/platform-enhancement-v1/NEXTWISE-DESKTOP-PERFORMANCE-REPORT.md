# Nextwise Desktop Homepage — Performance Report (Changeset A)

Baseline `8e6d896` (live production) vs release commit "Desktop homepage: remove per-frame whole-page style work
from the opening". Design, timeline, copy and N artwork unchanged; no hash-pinned homepage file modified.

## 1. How it was measured

- Production builds (`next build && next start`) of both commits on the same machine, the Supabase calls answered
  by a local stub so no network service is in the path.
- Headless Chrome via Playwright + CDP, one fresh browser context per run. **Cold** = empty cache, new tab.
  **Warm** = HTTP cache primed by an earlier visit, then a new tab (fresh sessionStorage, so the opening plays —
  a reload in the same tab skips the opening by design).
- Viewports 1280×800, 1440×900, 1920×1080; 1440 also with 4× CPU throttling and with a 40 ms / 20 Mbit/s network.
- Metrics from the page itself: FCP, LCP, CLS (layout-shift entries), Long Animation Frames (script time and
  *forced style and layout* time inside script), long tasks, rAF frame intervals; "N visible" = first frame
  where the N path is shown; "opening done" = first frame after the header fade has finished. A Chromium trace
  (devtools.timeline) of the opening gives style-recalculation and rAF-script totals.
- Base and release runs were interleaved; nothing else ran on the machine during the runs reported below.

Two caveats that matter for reading the numbers:

1. Headless Chrome composites in software here, so frame *intervals* (p50 50–100 ms) are much longer than on a
   real laptop GPU and mostly reflect the compositor, not the page. Compare base vs release only.
2. A first matrix was discarded because it was measured while the machine was also compiling, and it used the
   wrong "warm" definition. A second clean matrix (78 runs, release build that still had an N-image preload) and
   a confirmation matrix on the final commit (38 runs, preload removed) agree on every conclusion below. Raw data
   for all of them is in `evidence/performance/`.

## 2. Root causes found (with evidence)

| # | Cause | Evidence | Fix |
|---|---|---|---|
| 1 | Every animation frame, the engine and the thought-card loop read `window.scrollY` after writing styles. In Chromium that read forces an immediate style + layout of the page. | Long Animation Frame attribution: 156–202 ms of *forced style and layout* inside rAF script during the first 3.5 s (1440 cold: 185 ms median), 508–715 ms at 4× CPU. | `scroll-y.ts`: one passive scroll listener caches the value; loops read the cache; `layout()` refreshes it where layout is measured anyway. |
| 2 | The header fade wrote the custom property `--nw4-nav` on `<html>` every frame. A custom property changed on the root invalidates the style of every element (~1,570 here). | Trace: 10–11 *whole-page* style recalculations (>1,000 elements each) per opening, 149–180 ms. | Write `--nw4-nav` on the header elements (the only rules that read it — locked by a test that parses both stylesheets). |
| 3 | The ambient glow was positioned with `left`/`top` every frame: layout work and layout shifts. | CLS 0.10–0.13 on every desktop run, all during the opening. | Position by `transform: translate(…)` from a fixed origin; restored on cleanup. |
| 4 | *(investigated, not changed)* Late discovery of the N image (only referenced from an SVG inside the client stage). | The request already starts 19–31 ms after navigation in both builds; a high-priority preload made no measurable difference. It would also have modified a hash-pinned file, so it was removed. | none |
| 5 | *(investigated, not changed)* Start time is bounded by JS download + hydration + the designed 100 ms opening lead. | ~14 JS files / 270 KB on both builds; FCP 200–340 ms. | Design decision; reducing it would change the approved opening. |

Also checked and left as they are: the SVG mask and blur that draw the N (they are the approved look and no single
effect dominated when each was toggled), later-scene images (already lazy and low priority), the Supabase client
(evaluates in < 1 ms), duplicate listeners (none), artificial delays (only the designed lead).

## 3. Results — final commit (medians; base → release)

| Config | Runs | CLS (max) | Forced style/layout | LoAF script | Long tasks | Frame p50 / p95 | N visible | Opening done | FCP | LCP |
|---|---|---|---|---|---|---|---|---|---|---|
| 1280×800 cold | 3+3 | 0.127 → **0.0007** | 171 → **70 ms** | 325 → 272 ms | 2 (250 ms) → 2 (182 ms) | 67/183 → 50/133 | 772 → 715 ms | 1397 → 1382 ms | 300 → 320 | 660 → 668 |
| 1440×900 cold | 5+5 | 0.126 → **0.0007** | 185 → **80 ms** | 368 → 275 ms | 3 (283) → 3 (197) | 67/183 → 50/150 | 809 → 822 ms | 1409 → 1348 ms | 328 → 336 | 680 → 688 |
| 1440×900 warm | 5+5 | 0.127 → **0.0006** | 195 → **68 ms** | 348 → 231 ms | 2 (156) → 2 (118) | 67/167 → 50/150 | 674 → 590 ms | 1285 → 1241 ms | 208 → 200 | 612 → 536 |
| 1920×1080 cold | 3+3 | 0.101 → **0.0005** | 156 → **74 ms** | 351 → 257 ms | 2 (197) → 2 (190) | 83/167 → 100/150 | 851 → 740 ms | 1417 → 1388 ms | 332 → 340 | 772 → 712 |
| 1440×900 cold, 4× CPU | 3+3 | 0.123 → **0.0006** | 508 → **294 ms** | 1250 → 1128 ms | 11 (1377) → 9 (1117) | 150/250 → 133/200 | 1691 → 1583 ms | 2375 → 2280 ms | 596 → 580 | 1760 → 1660 |

Trace of the opening, 1440×900 warm, 6 runs each (median, range):

| | Baseline | Release |
|---|---|---|
| Style recalculation, total | 302 ms (296–336) | **229 ms** (205–253) |
| Style recalculations, count | 158 (137–167) | **72** (68–73) |
| Whole-page recalculations (>1,000 elements) | 10.5 (10–11), 157 ms | **4** (4–4), **57 ms** |
| rAF script | 190 ms (174–210) | **69 ms** (64–82) |
| Layout | 64 ms | 63 ms |
| Paint | 49 ms | 54 ms |

Slow network (40 ms, 20 Mbit/s), from the 78-run matrix: CLS 0.126 → 0.0003, forced style/layout 152 → 68 ms.

## 4. What this means

- **Measured and repeatable:** the opening no longer shifts the layout (CLS ~0.12 → < 0.001, below Google's 0.1
  "good" threshold on every run), forced synchronous layout in the frame loops is cut by more than half, and
  the per-frame whole-page restyle during the header fade is gone (rAF script −64 %). On a real laptop this is
  the main-thread work that shows up as choppy frames during the opening; the frame-interval percentiles improve
  modestly here, but headless software compositing caps how much that can show.
- **Not claimed:** a faster *start*. "N visible" medians move by −111 to +13 ms depending on the configuration,
  but the run-to-run ranges overlap (1440 cold: 719–927 ms base, 771–978 ms release; 1440 warm: 569–1005 vs
  554–890 ms) and three of the configurations have only three runs, so this is not a demonstrated improvement. The start is set by loading and hydrating the page plus the
  designed 100 ms lead, which this change deliberately does not alter.
- **Opening length:** already about 1.24–1.42 s on both builds at normal CPU (inside the 1–1.5 s target),
  ~2.3 s at 4× CPU. Achieved by the existing design, not by hiding loading.
- **Bundle:** +219 bytes of JavaScript transferred on the homepage (270,266 → 270,485 bytes); same 14 files.

## 5. Regression checks

- Desktop visual comparison 1280/1440/1920 and tablet 768/1024, reduced motion, 18 positions each: identical after
  scenes settle (≤ 0.06 % pixels, the same amount the baseline differs from itself between runs). Frames caught
  mid-transition differ in timing only — re-captured after settling, they match.
- Mobile: see the mobile responsiveness report — identical behaviour at 320–440 px, native scroll preserved.
- Tests: `desktop-performance.test.ts` (9 tests) locks each fix; all homepage suites pass except failures that
  already fail at the baseline (listed in the automated test report).

## 6. Not measured

Real GPUs and displays, Safari, Firefox, real devices, field data (RUM). Recommended after deployment: Vercel Speed
Insights or CrUX for CLS and INP on `/`.
