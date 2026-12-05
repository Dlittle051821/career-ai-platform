# Nextwise Mobile V1 — test report (homepage increment)

| Check | Result |
|---|---|
| Typecheck | Clean |
| Production build | Succeeds |
| Unit / source tests | 3,600 pass, 10 fail, 1 skipped (3,611) |
| New tests | 17 (`src/lib/home/v54/mobile-v1-touch.test.ts`), all pass |

## The 10 failures

- **8 inherited** from the baseline, unchanged: `approved-baseline.test.ts` (2), `ui-baseline/v563-baseline.test.ts` (4),
  `ciux01b-global-header.test.ts` (2). They pin the pre-V5 header and were already failing at `f8c362c`.
- **2 lock guards that now fire because this branch changes two locked homepage files**, as they are designed to:
  `cc24-ux-and-homepage-guard.test.ts` for `src/lib/home/v54/chapters.ts` (the hand-off) and `src/app/(site)/page.tsx`
  (one stylesheet import). They should be re-locked only when the founder approves the video. They were not edited.

## Browser checks (emulated Chromium, 390×844, touch) — all on the new build

| Check | Result |
|---|---|
| Opening plays without any input | Yes |
| No content before the N on first paint | Yes (was a card fragment) |
| Chapter order on swipes | hero → pathways → career → abroad → studio → trust → conversion |
| One swipe back | Returns one chapter |
| Tiny slow nudge | Stays on its chapter |
| Swiping on from the last chapter | Reaches the page below and the footer |
| Scrolling back up | Re-enters the story on a complete chapter |
| Three rapid swipes | Lands on one complete chapter, nothing left half-drawn |
| Reload mid-story | Same chapter, text visible |
| Reduced motion | Chapter changes without animated playback |
| Study Abroad card | Content inside the card (overflow 22 px → 0) |
| JavaScript errors | None |

## Not tested

Physical iPhone / Android, Safari/WebKit, tablets, 320–430 px matrix for this build, other routes, signed-in pages,
automated accessibility scan. These belong to the full Mobile V1 release after the homepage video is approved.
