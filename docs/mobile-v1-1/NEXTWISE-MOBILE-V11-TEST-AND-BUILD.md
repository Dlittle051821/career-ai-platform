# V1.1 release — tests, build, responsive, accessibility

Release branch `release/nextwise-mobile-v11-approved`, based on production `f8c362cfd76ec0fc6f2f0aacea206929872fb28d`.

**Build.** `next build` succeeds. `tsc --noEmit` clean. ESLint clean on changed files.

**Unit and guard tests.** 3,613 pass, 8 fail, 1 skipped (3,622).
- The 8 failures are the same 8 that fail on production `f8c362c` (header/navigation baselines:
  `approved-baseline` 2, `v563-baseline` 4, `ciux01b-global-header` 2). None is introduced by this release.
- 13 new V1.1 tests and the 17 Mobile V1 tests pass.
- Three narrow guards were re-pinned for the founder-approved files, following the repository's existing
  re-pin practice, each with a dated note in the test: the cc24 homepage hashes (6 files), the v54-ux engine-fork
  check (now lists the five V1.1 edits, still an exact match), and the v563 animated-N artwork hash.
- Not touched: `src/config/ui-baseline/v563-manifest.json` (owner-only). Its byte-level test already fails on
  production for the header files and now also lists the V1.1 files; it needs the owner's re-lock.

**Browser matrix** (headless Chromium, touch emulation, local production build; not real devices; WebKit not
installed in the build environment, so Safari is untested).

| Viewport | Chapter order | Body overflow | Country row | Six countries select + card updates | Reload |
|---|---|---|---|---|---|
| 320×568 | correct | 0 px | swipe both ways, Denmark fully visible | yes | ok |
| 360×800 | correct | 0 px | same | yes | ok |
| 375×812 | correct | 0 px | same | yes | ok |
| 390×844 | correct | 0 px | same | yes | ok |
| 430×932 | correct | 0 px | same | yes | ok |
| 768×1024 | correct | 0 px | same | yes | ok |
| 1024×1366 | correct | 0 px | same | yes | ok |

Also checked: buttons usable 2.5 s after navigation at every size; page position does not move while swiping the
row; fast swipes back up land on a chapter; no page errors or hydration errors; reduced motion shows the whole N,
headline and buttons at once; with JavaScript off the headline and 96 links are in the HTML.

**Accessibility.** Tabs keep `role="tab"`, `aria-selected`, roving `tabIndex` and arrow-key navigation. The row
scrolls natively and never traps vertical scrolling. Chip height is 34 px as before (below the 44 px guideline;
pre-existing, design locked).

**Not done.** Real-device and Safari testing; frame-rate and Core Web Vitals measurement.
