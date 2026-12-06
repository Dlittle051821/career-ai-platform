# Nextwise SEO & GEO V1 — install, Preview, production, rollback

Nothing in this release is pushed or deployed. These are the founder's steps.

## 1. Install (Windows PowerShell 5.1 or later)

Unzip `NEXTWISE-SEO-GEO-V1-PRODUCTION-READY.zip`, open PowerShell in the unzipped folder, then:

```powershell
powershell -ExecutionPolicy Bypass -File .\Install-Nextwise-SEO-GEO-V1.ps1
```

What it does, in order, stopping at the first problem:

1. Checks every package file against `SHA256SUMS.txt`.
2. Checks that `C:\carrier.ai` is the Nextwise repository and holds the baseline commit `4d09e58…`.
3. Verifies the Git bundle and fetches the release commit from it. No file in `C:\carrier.ai`'s working folder is changed, and its current branch is not switched.
4. Checks that the release commit's parent is the baseline and that its SHA is the one in `RELEASE-MANIFEST.txt`.
5. Creates the branch `feature/nextwise-seo-geo-v1` and a new worktree at `C:\carrier.ai-seo-geo-v1`. It refuses if that folder or branch already exists with different content.
6. Checks every changed file in the worktree against the manifest.
7. Runs `npm ci`, the typecheck, the SEO, launch-mode and career catalogue tests, and `next build`. Any failure stops the install. Add `-SkipBuild` to skip this step.
8. Prints the release commit SHA.

Options: `-RepoPath`, `-WorktreePath`, `-SkipBuild`, `-Push`.

It never force-pushes, never resets, never deletes a branch and never touches the Mobile V1.1 or V1.2 worktrees.

The installer was written for Windows PowerShell 5.1 and reviewed line by line, but it has **not been run**: the build session had no PowerShell. If it stops with an error of its own, the manual route below does the same thing.

Manual route, from `C:\carrier.ai` (replace `<package>` with the unzipped folder):

```powershell
git bundle verify <package>\nextwise-seo-geo-v1.bundle
git fetch --no-tags <package>\nextwise-seo-geo-v1.bundle refs/heads/feature/nextwise-seo-geo-v1
git rev-parse FETCH_HEAD          # must print the release commit in RELEASE-MANIFEST.txt
git branch --no-track feature/nextwise-seo-geo-v1 FETCH_HEAD
git worktree add C:\carrier.ai-seo-geo-v1 feature/nextwise-seo-geo-v1
```

If the bundle cannot be used, `seo-geo-v1.patch` is the same change as a patch: in a clean worktree at the baseline, `git apply --index seo-geo-v1.patch`, then commit. A commit made that way has a different SHA from the bundled one; the files are identical (`CHANGED-FILES.txt` lists their hashes).

## 2. Push the branch

```powershell
powershell -ExecutionPolicy Bypass -File .\Install-Nextwise-SEO-GEO-V1.ps1 -Push
```

or, from `C:\carrier.ai-seo-geo-v1`: `git push origin feature/nextwise-seo-geo-v1`. Only this branch is pushed. `release/m10` and the production branch are not touched.

## 3. Vercel Preview

Pushing the branch creates a Preview deployment in `nextwise-world-sta`. On the Preview address check:

| Address | Expect |
|---|---|
| `/ads.txt` | the one line, as plain text |
| `/sitemap.xml` | career URLs each with a `<lastmod>`; `/careers/a-z` present; no university or course URLs |
| `/robots.txt` | unchanged |
| `/careers` | the new sentence in the note under the catalogue; nothing else moved |
| `/careers/a-z` | every career, alphabetical, each link opens its profile |
| `/careers/data-scientist` → View source | title `Data Scientist: Career Path, Skills & Education \| Nextwise`; canonical on `www.nextwise.world` |
| `/careers?page=2` → View source | canonical ends `/careers?page=2` |
| Home, Pricing, Career Intelligence, Universities, sign-in, a phone | unchanged |

Preview addresses carry a noindex header; that is expected.

## 4. Production (after the founder approves the Preview)

Same workflow as Mobile V1.1, from `C:\carrier.ai-seo-geo-v1`:

```powershell
vercel deploy --prod --skip-domain
# check the staged address, then:
vercel promote <staged-url>
```

Then confirm `https://www.nextwise.world/ads.txt` returns the line and `https://www.nextwise.world/sitemap.xml` shows `<lastmod>` on career URLs.

Before deploying, check in Vercel that production is still commit `4d09e58`. If Mobile V1.2 (or anything else) has been released first, this branch must be rebased onto the new production commit and re-tested; do not deploy it as it is, or it would undo that release. The installer checks the release commit against the baseline; it cannot see what Vercel is serving. Mobile V1.2 and this release touch different files.

## 5. Rollback

Promote the previous production deployment in Vercel: `dpl_HA5A6jStkSpivtrkeE7E2TRk4UMa` (commit `4d09e58`). No database change was made, so there is nothing else to undo. To remove the local install: `git worktree remove C:\carrier.ai-seo-geo-v1` and `git branch -D feature/nextwise-seo-geo-v1`.
