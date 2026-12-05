# Nextwise Mobile V1.2 — root-cause analysis

Evidence: the founder's iPhone 17 Pro Max recording (384×848, 32.5 s, 1,950 frames, inspected at 60 fps for
motion and at 4 fps as contact sheets), the live source at `4d09e58`, and reproductions in Chromium with touch
input at 440 px wide. **No physical device was available to the engineer.** "Confirmed" below means confirmed
against the recording and reproduced in emulation; it does not mean verified on the phone.

## Finding 0 — the phone was showing the reduced-motion version of the homepage (confirmed from the recording)
- At rest the hero's question cards do not drift: between 4.6 s and 6.0 s only 2 % of frames differ from the
  previous one (same at 14.8–17.4 s). With motion on, those cards move in every frame.
- The opening N animation never plays: the first page frame (2.5 s) already shows the complete hero.
- Scenes change by an in-place see-through fade, not by the approved rising sheet or circular wipe.
- These three are exactly the code paths taken when the browser reports `prefers-reduced-motion: reduce`
  (iOS Settings → Accessibility → Motion → Reduce Motion, or the browser's own setting).
- Consequence: every defect in the recording is a defect of the reduced-motion path, which earlier QA only
  checked at rest. The motion-on path has still not been seen on a real iPhone (see "Remaining uncertainty").

## Defect B — two scenes visible at once
1. Component: `src/lib/home/v54/engine.ts`, scene layers and scene copy (`layers.forEach`, `for (const it of items)`).
2. Recording: 10.0–11.75 s (Journey → Career), 14.0 s, 17.75–19.5 s ("Study in Europe" under "One account. Two
   workspaces."), 21.0–23.0 s (Studio under "Student-first guidance").
3. Evidence: side-by-side with the approved video (`reports/transition-approved-vs-iphone.jpg`): approved = a sheet
   rises over the old scene; phone = both scenes drawn in place, half transparent, for about 2 s.
4. Root cause (confirmed): with reduced motion the next scene's opacity was tied to the scroll position
   (`opacity = win(pr, 0.3, 0.7)`, copy likewise), and the old scene stayed fully drawn underneath until the
   transition ended. A finger moving slowly through that range holds the mix on screen.
5. Correction: one scene at a time. The next scene appears and the previous one leaves at the same half-way
   point; copy is never half-faded; the N stays steady.
6. Proof: stepping through all 493 scroll positions of the story at 440×956 with reduced motion shows exactly one
   scene at every position (live build: mixes throughout each transition). Unit tests in `mobile-v12.test.ts`.

## Defect A — lag, then a jump
1. Component: `src/lib/home/v54/chapters.ts`, `settle()` and `onResize()`.
2. Recording: hero → Journey at 8.0–9.2 s: 6 of 72 frames change (a 685 ms freeze, then an instant change).
   Abroad → Studio: only 36 % of frames carry new content, longest freeze 635 ms.
3. Root cause (confirmed in emulation): with reduced motion, after the finger lifts and scrolling goes idle the
   controller jumps the scroll position straight to the nearest chapter. In the iPhone-shaped session the live
   build moved the page 10 times with no finger on the screen, by up to 1,926 px. A second source: every
   viewport resize (bars hiding or returning) re-ran `jump()` to the current chapter.
4. Correction: with reduced motion a finger scroll is left where the finger put it (the scenes now switch whole,
   so there is nothing to tidy). A resize that does not change the story's geometry no longer moves the scroll.
5. Proof: same session on the fix: 0 scroll movements without a finger.
6. Uncertainty: frame pacing on the phone itself is not measured.

## Defect C — the page shrinks and zooms
1. Component: stage sizing in `engine.ts` `layout()`, `stage.ts`, and the header script in
   `src/lib/navigation/header-geometry.ts`.
2. Recording: 2.5–3.75 s the page is drawn small between the browser's top and bottom bars with wide side
   margins; at 3.75–4.0 s the bars hide and the whole page grows; at 28 s the bars return and it shrinks again.
3. Root cause (confirmed): the story is a 390×844 stage scaled by `min(width/390, visibleHeight/844)`. On a
   440-px-wide phone with bars showing, height is the limit: 735 px visible → scale 0.87 (stage 383 px wide);
   bars hidden → 956 px → scale 1.13. The browser in the recording resizes its viewport when the bars move, so
   the stage rescales each time. It is an element transform: `visualViewport.scale` stays 1 (not browser zoom).
4. Correction: on coarse-pointer devices the story is sized from the tallest viewport reported at the current
   width (including the browser's large-viewport unit) and never shrinks until the width changes. The header
   script follows the same rule on every page. Pinch-zoom is untouched; no overflow is hidden.
5. Proof: unit tests; in the session the fix rescales once (bars first hide) and not again when they return.
6. Uncertainty and trade-off: (a) in a browser that only reveals the full height when its bars first hide, one
   growth remains at the first scroll; in Safari the large viewport is known up front, so none is expected.
   (b) While bars are showing, the bottom of the stage sits under them until they hide.

## Defect D — N unstable
1. Component: the N mark in `engine.ts` (`placeN`).
2. Recording: the N changes size at 3.75–4.0 s and 28 s (with the page) and fades in and out between scenes.
3. Root cause (confirmed): no separate N fault. Its size follows the stage scale (Defect C); with reduced motion
   its opacity followed the scroll (`|qq − 0.5| × 2.4`), so it faded out and back at each scene change.
4. Correction: C fixes the size; the N is now steady in reduced motion and moves with the scene switch.
5. The artwork, mask and gradient are unchanged.

## Remaining uncertainty (not hypotheses presented as causes)
- **Motion-on path on iOS.** With Reduce Motion off, a swipe is completed by scripted scrolling that starts when
  the finger lifts. Whether that competes with iOS momentum scrolling is unknown: it cannot be reproduced in
  Chromium and the recording does not show that path. It is deliberately not changed in V1.2. The Preview test
  must cover both settings.
- Which app the recording was made in is inferred from its bars (top: close, address, bookmark, share; bottom:
  back, forward, "Ask", home, tabs); it resizes the viewport when they hide.
