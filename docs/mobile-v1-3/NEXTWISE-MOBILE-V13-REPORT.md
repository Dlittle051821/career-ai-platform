# Nextwise Mobile V1.3 — fluid one-swipe navigation and interaction audit

**Status: built and tested in browser emulation. Not pushed, no Preview, not deployed, not tested on a real phone.**
Baseline: live production `4d09e58fdc1d18a67a0043a7a3c38a91efe885f1` (`dpl_HA5A6jStkSpivtrkeE7E2TRk4UMa`, verified in
Vercel on 6 Dec 2026). The branch is two commits on that baseline: V1.2 (`c38151f`, never deployed) and V1.3.

## 1. What the scroll system was, and what changed
The homepage uses one custom engine (no GSAP, Framer Motion or ScrollTrigger): a sticky stage, scenes drawn as a
pure function of scroll position in one `requestAnimationFrame` loop, and a chapter controller that completed each
gesture by scrolling the page from script.

That last part is the problem on phones. A script that moves the page after the finger lifts runs at the same
time as the phone's own momentum scrolling. This is the most likely source of "lag, then a jump" with motion on;
it cannot be reproduced in desktop Chromium and has not been measured on a device.

V1.3 on touch devices (coarse pointer) only:
1. **The browser lands the chapters.** Native CSS scroll snapping (`scroll-snap-type: y mandatory`), one snap
   point per chapter with `scroll-snap-stop: always`. No script scrolls the page during or after a touch: the wheel
   handler, the touch hand-off and the idle settle all stand down. No `touchmove` listener, no `preventDefault`,
   no `touch-action` override, no `scrollIntoView`.
2. **Chapters are half a screen apart** (they were 1.4–2.3 screens). A drag of a quarter of the screen commits
   even with no momentum; a small accidental movement returns; a drag of up to three quarters of the screen still
   lands on the next chapter, not the one after.
3. **Scenes follow the finger exactly.** The trailing ease behind the scroll position is off on touch.
4. **Everything below the story scrolls freely.** It is one tall snap area, so the tools, links and footer are
   never paged.
5. **Back button returns to the chapter you left.**
6. Links, keyboard and the "Watch how it works" tour still move by chapter, using the browser's smooth scroll.

Desktop (fine pointer) takes none of these paths: scripted chapter moves, one screen per unit, eased follow.
The transition visuals, copy, order, colours, N artwork and timings of the opening are unchanged.

## 2. Swipe behaviour (emulated phone, 440×956; emulation has no momentum)
| Gesture | Result |
|---|---|
| Movement of 3 % of the screen | stays on the chapter |
| Ordinary swipe up ×6 | hero → journey → career → abroad → studio → trust → closing, one each |
| Swipe down | one chapter back each |
| Hard fast flick (70 % of the screen in 90 ms) | one chapter |
| Slow drag of 30 % | next chapter |
| Swipe up from the closing chapter | leaves the story; content below scrolls by the distance dragged |
| To the bottom and back up | reaches the end of the page; returns to the hero |
| Same with reduced motion; same at 390 px | same results |
Page moved with no finger down: 0 times. Horizontal overflow: 0 px. Browser zoom scale: 1 throughout.

## 3. Interaction audit
Inventory: 79 controls across the seven chapters and the content below (`control-inventory.txt`); every one is the
topmost element at its own centre (nothing invisible intercepts touches) except the skip link, which is hidden
until focused by design. All 60 link destinations answer; the one external link (DAAD) could not be reached from
the test machine.

Functional run, 37 checks, all pass (`interaction-test-log.txt`):
- Get started free, Discover My Path, Explore Career Paths, Explore programmes (Sweden → `/courses?destination=SE`),
  free discovery conversation, Start Exploring, Book a Free Discovery Session, Create a Free Account, header
  Sign up: each opens its existing route, and Back returns to the chapter it was tapped from.
- Watch how it works starts the guided tour; touching the page stops it.
- Menu opens (26 links), a drag on it does not scroll the page, it closes, scrolling resumes.
- Career Intelligence tabs and Student Studio tabs switch.
- Country row: horizontal swipe moves the row and not the page; all six countries select and update the card.
- A drag that starts on a button scrolls and does not activate it; a vertical swipe that starts on the country
  row changes chapter.
Found and fixed while testing: a leftover snap area pulled the next page down when leaving the homepage.
Not changed: touching outside the open menu closes it and the page then scrolls (same as live).
Not exercised: sign-in with a real account, the sign-up form submission, anything behind login.

## 4. Other results
- TypeScript, ESLint (changed files), `next build`: pass.
- Suite: 3,632 pass, 12 fail, 1 skipped. 8 are the inherited header/navigation baselines; 4 are lock guards for the
  files this work changes (`engine.ts`, `chapters.ts`, `motion.ts` and the engine-fork check), left failing until
  the Preview is approved. 23 V1.2 and V1.3 tests are new and pass.
- Phone/tablet matrix (320×568, 360×800, 375×812, 390×844, 430×932, 768×1024, 1024×1366): chapter order, 0 px
  overflow, six countries, no page errors.
- Desktop vs live at 1280/1440/1920: 51 of 54 screenshots identical; the 3 others are the animated Journey scene.
- Frame times in headless Chromium while scrolling: p50 16.7 ms, p95 33 ms, worst 83 ms. These describe the
  test machine, not an iPhone.

## 5. What is not known
- Nothing here has run on a real iPhone or in Safari/WebKit. Native snapping is a different mechanism from what
  is live; how iOS chooses the landing chapter from a real flick, and how the half-screen spacing feels, must be
  judged on the device. The spacing is one constant (`V54_TOUCH_GAP`).
- In an app that only reveals its full height when its bars first hide, one size change may remain at the first
  scroll (from V1.2).

## 6. Real-device procedure (Preview)
Same app as the earlier recording, then Safari; Reduce Motion ON and OFF. Record: cold load; six single swipes
up; six down; one hard flick; a slow drag released half-way; the country row (swipe, tap all six); every button
in section 3 with Back; menu open/close; scroll to the footer and back; rotate and return; reload mid-page.
