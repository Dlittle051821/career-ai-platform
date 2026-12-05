# V1.1 — tests, build, accessibility, responsive

**Build.** `next build` succeeds. `tsc --noEmit` clean. ESLint clean on changed files.

**Tests.** 3,595 pass, 15 fail, 1 skipped (3,611).
- 13 new V1.1 tests pass (`src/lib/home/v54/mobile-v11.test.ts`); the 17 Mobile V1 tests still pass.
- 8 failures are inherited from the baseline (header/navigation baselines: approved-baseline 2, v563-baseline 4, ciux01b 2).
- 7 failures are lock guards reporting files this work was asked to change:
  `cc24-ux-and-homepage-guard` ×5 (`page.tsx` and `chapters.ts` from Mobile V1; `engine.ts`, `motion.ts`,
  `NextwiseV54Hero.tsx` from V1.1), `v54-ux` "engine fork is exactly the documented edits", `v563` "animated N keeps
  its original artwork file". The guards were not edited; they need an owner re-lock on approval.

**Responsive (emulation).** Country row verified at 320, 390 and 430 px wide. Homepage take recorded at 390×844.
Still open from Mobile V1: short screens (390×664, 320×568) scale the stage down.

**Accessibility.** Tabs keep `role="tab"`, `aria-selected`, roving `tabIndex` and arrow-key navigation. Horizontal
scrolling is native, so it works with switch control and screen-reader swipe; the row never traps vertical
scrolling. Reduced motion keeps the instant opening. Chip target height is 34 px, as before (below the 44 px
guideline — pre-existing, not changed because the design is locked).

**Not done.** Real-device and Safari testing; frame-rate and Core Web Vitals measurement; other routes.
