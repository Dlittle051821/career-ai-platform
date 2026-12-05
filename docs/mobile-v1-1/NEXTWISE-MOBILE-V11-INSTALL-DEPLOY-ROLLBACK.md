# V1.1 release — install, deploy, rollback

- Production baseline: `f8c362cfd76ec0fc6f2f0aacea206929872fb28d` (`feature/pricing-v31-production-ready`).
- Release branch: `release/nextwise-mobile-v11-approved` (three commits on the baseline; SHA in the package manifest).
- No database migration, no environment variable, no dependency change. Payment, pricing, entitlements, Supabase,
  authentication and university code are not touched.

**Install (Windows PowerShell 5.1)** — from the unzipped package folder:
```
powershell -ExecutionPolicy Bypass -File .\Install-Nextwise-Mobile-V11.ps1
```
Creates the worktree `C:\carrier.ai-mobile-v11-release` on the release branch from the bundled Git history, after
verifying checksums, the repository, the baseline and every changed file. It does not push. Add `-Push` to push
the release branch (never forced).

**Deploy**
1. `-Push` creates a Vercel Preview for the branch. Check it on a real phone.
2. Staged production build of the exact commit, without domains: `vercel deploy --prod --skip-domain` from the worktree.
3. Smoke-check the staged URL, then `vercel promote <staged-url>`.
4. Confirm both domains serve the release commit.
Do not change the Vercel production branch setting and do not push to the production branch.

**Rollback.** `vercel promote dpl_49d9wDoiLoG7UdrxSYxfCJJHCUMd` (the current production deployment), or Instant
Rollback in the Vercel dashboard. No data to restore. Browsers may cache the favicon for a while.
