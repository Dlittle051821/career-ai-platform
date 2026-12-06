# Nextwise mobile — native scrolling (phone homepage as ordinary sections)

**Status: built and tested in browser emulation. Not pushed, no Preview, not deployed, not tested on a real phone.**
Baseline: live production `4d09e58fdc1d18a67a0043a7a3c38a91efe885f1`. One commit on top; nothing from V1.2/V1.3 is merged.

## 1. Root cause, and why this is a different approach
On phones the homepage was the desktop cinematic engine on a portrait canvas: a sticky full-screen stage, seven
scenes layered on top of each other, drawn every frame from the scroll position, with a controller that moved the
page to the next chapter. Everything the founder saw on the iPhone follows from that design: scenes drawn over
each other mid-transition, the page moving by itself after a swipe, the stage rescaling with the browser's bars,
and work on every scroll frame. V1.2 and V1.3 repaired parts of it; this release removes it from phones.

## 2. What phones get now
- The seven scenes are **ordinary sections in normal page flow**, in the same order with the same content and
  artwork. The browser scrolls them natively, with its own momentum.
- **Removed on phones:** the sticky stage, the chapter controller, script-driven scrolling, scroll snapping, the
  scroll-linked scene transitions (rise, wipe, cross-fade, dim and blur of the outgoing scene), the travelling N,
  the guided tour, the drifting question cards and their scroll-linked line-up, the timed opening with the drawn N.
- **Kept, lightweight:** each section fades up once (0.28 s, opacity and 14 px) when it first comes into view and
  then stays; the N fades in over 0.5 s; tab switches keep their short cross-fade; the Journey and Career
  Intelligence scenes keep their own small entrance animations.
- **No running loops:** nothing is drawn from the scroll position; the only scroll listener stores the scroll
  position (debounced) so Back and reload return to the same place.
- **Sized from the width only**, so the browser's bars showing or hiding cannot resize anything.
- "Watch how it works" scrolls once to the next section.
- A still copy of the N sits where the travelling N used to rest in Career Intelligence, Study in Europe and the
  closing section.

## 3. Visible differences on phones (please review)
1. No transitions between scenes; they are stacked sections.
2. The fixed header gets a plain light backing once the page is scrolled, so content passing under it stays
   readable (none over the hero). This is the one added visual element.
3. No drawn N opening; the N fades in.
4. The question cards in the hero are still.
5. The small N above "Student Studio" and "How we guide you" is not shown (it would sit under the header).

## 4. Desktop
Desktop and landscape start the same cinematic controllers as before. Shared code changed in two places only:
a tab switch is now always redrawn (it was skipped with reduced motion, so tabs did not change for those
visitors), and the engine/motion files gained the native-scroll branch, which desktop never enters.
Live vs this release at 1280/1440/1920 (reduced motion, PNG): 51 of 54 screenshots identical; the other 3 are the
animated Journey illustration. All 27 route screenshots identical.

## 5. Tests (emulation: Chromium, touch input; not real devices; WebKit not available here)
41 checks per run (`interaction-test-*.txt`): page moves by what the finger drags and stays; nothing moves after
the finger lifts; direction reverses immediately; end of page and back to top by ordinary swipes; no section left
hidden; a browser-bar height change resizes nothing and moves nothing; every CTA opens its existing route and Back
returns to the same place; menu; Career Intelligence and Studio tabs; country row (horizontal swipe moves the row
only, six countries, page does not move); a drag that starts on a button scrolls without opening it; reload keeps
the place.

| Viewport | Result |
|---|---|
| 440×956, 430×932, 390×844, 375×812 | 41 / 41 |
| 440×956 reduced motion | 41 / 41 |
| 440×956 with 4× CPU slowdown | 41 / 41 |
| 360×800 reduced motion, 320×568 | 40 / 41 — the one miss in each is the test tapping a partly clipped chip or scrolling before leaving; behaviour checked by hand-written trace |
| 768×1024, 1024×1366 (portrait tablets) | 38–39 / 41 — misses are test artefacts of the centred column, plus one real limit below |

Frame time while scrolling on the test machine: p50 16.7 ms, p95 16.8 ms, worst 33 ms; with 4× CPU slowdown p50 33 ms,
p95 50 ms. Layout shift 0. These are not phone measurements.

Unit suite: 3,618 pass, 13 fail, 1 skipped. 8 are the inherited header baselines. 5 are locks on files this
release changes: four content hashes (`page.tsx`, `V54Motion.tsx`, `engine.ts`, `motion.ts`) and the engine-fork
check. They compare file contents with the approved baseline, so they fail for any change to those files; they
were not re-pinned. 10 new tests pass. TypeScript, ESLint and `next build` pass.

## 6. Known limits
- Not tested on a real phone or in Safari.
- Each section is the 390×844 composition scaled to the screen width, so sections are about one screen tall;
  the Journey section is taller on narrow phones so its text stays readable.
- Portrait tablets show the sections as a centred column. A tablet whose window becomes wider than tall switches
  to the desktop story (as before).
- Pages other than the homepage were not changed or audited in this release.
- The red address-bar icon is unexplained; certificates, domains and redirects are in order (checked in Vercel).
