# Nextwise Mobile V1.2 — architecture, viewport, N, performance, tests

## Scroll and animation architecture (what exists, what changed)
- One custom engine (no GSAP, no second framework): scenes are a pure function of the scroll position
  (`engine.ts`), ambient hero motion is a function of time (`motion.ts`), chapter landing is `chapters.ts`.
  One `requestAnimationFrame` loop per controller, passive scroll/touch listeners, no `touchmove` listener,
  no React state on scroll.
- V1.2 changes only: (1) reduced motion — scenes switch whole and nothing scrolls after the finger lifts;
  (2) coarse pointers — the story is sized from a stable height; (3) resize no longer moves the scroll unless
  the story's geometry changed. Motion-on choreography, timings, copy and desktop are unchanged.

## Viewport strategy
- Desktop / fine pointer: unchanged (measures the sticky element, `100svh`).
- Phones and tablets: tallest of the small and large viewport units, remembered per width. Chosen over `dvh`
  because a dynamic unit is exactly what caused the rescaling; chosen over a fixed `svh` because that leaves the
  page permanently small with side margins on tall phones.
- Not done: `user-scalable=no`, `overflow-x:hidden`, transforms on `html`/`body`.

## N animation
No change to artwork, mask, sheen or geometry. Reduced motion: steady opacity. Size stability comes from the
viewport fix.

## Measurements (emulation; Chromium, touch input, 440 px wide, bars 735 ↔ 956 px, reduced motion)
| | Live V1.1 | V1.2 fix |
|---|---|---|
| Scroll moved with no finger down | 10 times, up to 1,926 px | 0 |
| Scroll positions showing more than one scene (493 checked) | throughout every transition | 0 |
| Stage rescales when bars return | yes | no |
| Browser zoom (`visualViewport.scale`) | 1 | 1 |
| Horizontal overflow | 0 px | 0 px |
| Frame time while scrolling p50 / p95 / worst | 16.7 / 16.8 / 83 ms | 16.7 / 33.3 / 67 ms |

Frame times are from software-rendered headless Chromium and say nothing about the iPhone. From the founder's
recording (real device, live build): during transitions 36–67 % of 60 fps frames carried new content, with
freezes of 184–685 ms.

## Tests
- TypeScript, ESLint (changed files), `next build`: pass.
- Suite: 3,620 pass, 11 fail, 1 skipped. 8 are the inherited header/navigation baselines. 3 are lock guards
  reporting the two files this fix changes (`engine.ts`, `chapters.ts`) and the engine-fork check; they are left
  failing on purpose until the founder approves the Preview, then re-pinned as for V1.1. Nothing was weakened.
- 10 new V1.2 tests pass (`mobile-v12.test.ts`).
- Desktop lock, live vs fix, 1280/1440/1920, reduced motion, PNG: 51 of 54 identical; the other 3 are the
  animated Journey illustration (9–56 px). All 27 route screenshots identical.
- Phone/tablet matrix at 320×568, 360×800, 375×812, 390×844, 430×932, 768×1024, 1024×1366 (motion on): order,
  0 px overflow, six countries, reload, no errors — pass.

## Real-device verification — NOT DONE
No physical iPhone, Android phone or Safari was available. Procedure for the founder on the Preview:
1. Open the Preview URL in the same app used for the recording, then in Safari.
2. Settings → Accessibility → Motion → Reduce Motion: test once ON and once OFF, and say which was used.
3. Screen-record: cold load; slow drag through all seven chapters stopping part-way; fast swipes; scroll back
   up until the bars return; reload mid-page; rotate and rotate back.
4. Check: the page does not change size after the first scroll; never two headings at once; nothing moves after
   the finger lifts (Reduce Motion ON); the N keeps its size.
