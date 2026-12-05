# V1.1 — install, deployment plan, rollback

**Status: not deployed. Nothing pushed. Waiting for "APPROVED — DEPLOY NEXTWISE MOBILE V1.1".**

- Baseline: production `f8c362cfd76ec0fc6f2f0aacea206929872fb28d` (`feature/pricing-v31-production-ready`).
- Mobile V1 commit: `fa92971d3f0692b8b3ca4bfd1770d2d8a08b7dfa` (local, in `0001-…patch`).
- V1.1 commit: see `MANIFEST.txt` (in `0002-…patch`). Branch: `feature/mobile-experience-v1-1-logo-refinement`.

**Install**
```
git fetch origin
git checkout -b feature/mobile-experience-v1-1-logo-refinement f8c362cfd76ec0fc6f2f0aacea206929872fb28d
git am 0001-*.patch 0002-*.patch
npm ci && npm run build && npx vitest run
git push -u origin feature/mobile-experience-v1-1-logo-refinement   # creates a Vercel Preview only
```
No database migration, no environment variable, no dependency change. Payment, pricing, entitlements, Supabase,
authentication and university code are not touched.

**Deployment plan (after approval)**
1. Review the Preview on a real iPhone and Android phone: opening, country swipe, closing N.
2. Owner re-locks the seven guard baselines listed in the test report.
3. Merge to the production branch by the normal route (no force-push); confirm favicon and home-screen icon update.

**Rollback.** Redeploy the previous production deployment in Vercel (instant), or `git revert` the V1.1 commit
(and the Mobile V1 commit if wanted). No data to restore. Browsers may cache the old or new favicon for a while.
