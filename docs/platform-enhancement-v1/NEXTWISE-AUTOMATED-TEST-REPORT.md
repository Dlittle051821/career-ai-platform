# Platform Enhancement V1.0 — Automated Test Report

Release tree = baseline `8e6d896` + Changeset A + Changeset B. Every suite was also run on the baseline, so
inherited failures are separated from new ones.

| Suite | Baseline | Release | New failures |
|---|---|---|---|
| TypeScript (`tsc --noEmit`) | pass | pass | — |
| ESLint | 0 errors, 6 warnings | 0 errors, 6 warnings (the same pre-existing homepage `<img>` warnings) | none |
| Vitest (all unit/static suites) | 3,618 passed, **13 failed**, 1 skipped | 3,648 passed, **13 failed**, 1 skipped | **none** — the 13 are identical |
| New: `desktop-performance.test.ts` | — | 9/9 | — |
| New: `document-hub.test.ts` | — | 21/21 | — |
| DB security CC-25/CC-26 (`npm run test:db-security`) | 52/52 | 52/52 | none |
| New: Document Hub DB security (`npm run test:db-document-hub`) | — | 174/174 checks (12 tests) | — |
| Browser E2E, Document Hub (production build, switch on) | — | 78/78 | — |
| Browser, switch off (Hub invisible, shell unchanged) | — | 4/5 — see note | — |
| Desktop performance matrix | 78 + 38 runs, see performance report | | |
| Mobile homepage regression (6 widths + reduced motion) | identical metrics | identical metrics | none |
| Visual comparison homepage | 132 frames | see visual report | none |

## Inherited failures (fail identically on the baseline; not touched)
- `cc24-ux-and-homepage-guard` hash pins for `src/app/(site)/page.tsx`, `V54Motion.tsx`, `engine.ts`, `motion.ts`
  (changed by earlier approved releases without re-pinning)
- `approved-baseline.test.ts` (2), `v563-baseline.test.ts` (4), `ciux01b-global-header.test.ts` (2): navigation
  and locked-file baselines awaiting the owner's re-lock
- `v54-ux.test.ts` engine-fork content lock

No lock was deleted, weakened or re-pinned. One lock this release would have broken
(`NextwiseV54Home.tsx`, by an image preload) was respected by removing the preload.

## Note — switch-off 404
With the switch off, `/studio/documents` renders the Not Found page with `noindex`, but HTTP status 200: the
existing `src/app/studio/loading.tsx` streams the response before `notFound()` runs (same as any `notFound()` under
`/studio` today). Fixing it means changing that shared loading boundary, so it is reported, not changed.

## Not run
WebKit and Firefox (not available here), real devices, axe accessibility scan, the repository's Playwright visual
suite (`verify:visual`), the real Supabase Storage API / PostgREST, real ClamAV, PowerShell execution of the
installer (see build report).
