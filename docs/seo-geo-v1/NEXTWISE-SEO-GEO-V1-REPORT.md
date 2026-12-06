# Nextwise SEO & GEO Technical Fix V1.0 — release report

Date: 6 December 2026. Status: built and tested; **not pushed, no Preview, not deployed**.

- Baseline (live production, verified in Vercel on 6 Dec 2026): `4d09e58fdc1d18a67a0043a7a3c38a91efe885f1`, deployment `dpl_HA5A6jStkSpivtrkeE7E2TRk4UMa`, project `nextwise-world-sta`.
- Branch: `feature/nextwise-seo-geo-v1`, one commit on the baseline. The commit SHA is in `RELEASE-MANIFEST.txt` in the release package and is printed by the installer.
- Source: the founder's local repository (`C:\carrier.ai`), read at the baseline commit. That folder's checked-out branch and uncommitted work were not touched.

## 1. What changed, in one table

| Area | Before | After |
|---|---|---|
| `/ads.txt` | 404 (HTML not-found page) | 200, plain text, one Google seller record |
| Sitemap: career dates | no `lastmod` on any URL | each career carries its record's own `updated_at` |
| Sitemap: failure | one thrown read error failed the whole sitemap | the failed source is skipped, the rest is served |
| Sitemap: A to Z index | not present | `/careers/a-z` listed |
| Career catalogue pages 2+ | canonical pointed at page 1 | each numbered page is its own canonical page |
| Route to every career | 24 a page behind pagination | plus `/careers/a-z`: every career as a plain link |
| Career profile title | `Data Scientist \| NextWise` | `Data Scientist: Career Path, Skills & Education \| Nextwise` |
| Career profile description | the summary only | summary + top skills + main route + field, from the record |
| Career profile share card | no image (page-level card replaced the site card) | site share image restored |
| Career breadcrumb data | Home / Career Explorer / career | Home / Career Explorer / field / career (the trail the page shows) |
| Brand in titles, share cards, JSON-LD | `NextWise` | `Nextwise` (`NextWise` declared as an alternate name) |
| Organization / WebSite JSON-LD | separate, unlinked | stable `@id`s; the website names the organisation as publisher |
| `*.vercel.app` copies of production | indexable | `X-Robots-Tag: noindex, nofollow` on those hosts only |
| `/profile/onboarding` | no noindex of its own | noindex (it already redirected anonymous visitors) |

## 2. What a visitor sees differently

Two things, both in the Career Explorer:

1. `/careers`: one sentence added at the start of the existing small-print note under the catalogue: "See every career, A to Z."
2. A new page, `/careers/a-z`, reached from that link. It uses the Career Explorer's existing page frame and text styles.

Nothing else. Evidence is in section 10.

## 3. ads.txt

- File: `public/ads.txt`. Content: `google.com, pub-5775818241991669, DIRECT, f08c47fec0942fa0`.
- The publisher ID is the one the founder supplied in the NW-SEO-GEO-01 directive (section 18, "Actual publisher configuration"). `f08c47fec0942fa0` is Google's own certification-authority ID, the same for every AdSense publisher.
- **To confirm before production:** compare the line with the snippet shown in the AdSense account (Sites → ads.txt). If the account shows a different ID, change the one line.
- Served as a static file: 200, `text/plain`, no login, no HTML. Allowed in every launch mode (`launch-mode.ts`). Not blocked in robots.txt. The apex domain reaches it through the existing 308 redirect to `www`.
- ads.txt authorises a seller. It does not verify site ownership by itself in every case and does not approve the AdSense account. No ad script is added by this release and no ads are switched on.

## 4. Sitemap coverage

| Group | In sitemap | Notes |
|---|---|---|
| Fixed public pages | 20 | the 19 already listed, plus `/careers/a-z`. No `lastmod`: no trustworthy change date exists for them, so none is invented |
| Career profiles | every career anonymous visitors may read (100 on the live site on 5 Dec 2026) | `lastmod` = the row's `updated_at`, kept by the `set_updated_at` trigger |
| University profiles | 0 | see below |
| Course pages | 0 | see below |

**Universities and courses are not in the sitemap, on purpose.** University Discovery V3 keeps institution records behind Verified access, and the course database is staff-only (`src/lib/supabase/education/university-access.ts`). An anonymous visitor, and so every search engine, gets the locked preview with a `noindex` tag on `/universities/<slug>`. Listing those addresses would put noindex pages in the sitemap. The sitemap code already includes published universities and courses whenever the data layer returns them; opening those pages to the public is a product and pricing decision, not something this release changes. The first-audit note that these pages were "absent" was correct as an observation and is explained by this rule.

Not listed, also on purpose: `/tools` (a "coming soon" page), `/compare` and `/courses/compare` (noindex, query-driven), all account, payment, admin and counsellor routes.

The sitemap is generated per request (it is never frozen at build time; a test guards this). Each source is capped at 5,000 rows. At the current size one sitemap file is right; a sitemap index is only needed near 50,000 URLs.

## 5. robots.txt

No change was needed. The source already disallows `/dashboard /studio /counsellor /profile /saved /applications /payments /agreements /pricing/checkout /discovery-session /welcome /recommendations /roadmap /pay /login /register /forgot-password /reset-password /auth /admin /api /go` and names the sitemap. The first audit's remark that three of these were missing came from a shortened summary of the file, not from the file; the live file was re-read in full on 6 Dec 2026 and matches the source.

Every one of those areas also has its own `noindex` and, where it holds personal data, a sign-in check. A new test asserts both. robots.txt is not the access control.

## 6. Career discoverability

- Verified: the catalogue shows 24 careers a page with real `<a>` links for Previous/Next, so pages 2 to 5 were always reachable. But all of them declared page 1 as canonical, which tells a search engine to disregard them and their links. That, plus three featured cards, is why only about 26 careers looked directly linked.
- Fixed in two ways: numbered pages are now canonical to themselves (filtered and searched views still point at `/careers`), and `/careers/a-z` links every career from one page that is itself linked from the catalogue and listed in the sitemap.
- Every career is now at most two links from `/careers`.

## 7. Career salary and source data

No salary figure exists in the career records, by an earlier product decision (Career Explorer V5: "No salary figure is shown anywhere"; salary research is the Gemini handoff). The records hold 1 to 5 scores, not amounts, and no source or review date. Nothing was added. Showing pay would need a licensed, dated source and the founder's decision. The new descriptions are tested to contain no pay or demand claim.

## 8. Brand spelling and contact emails

- Search titles, share cards and structured data now say "Nextwise". On-page copy still uses the central `BRAND_NAME` ("NextWise") and was not rewritten: that would change the footer and many screens, and some of those files are under the design lock.
- One search description still says "NextWise": the homepage's (`src/app/(site)/page.tsx`). That file is hash-pinned by the homepage guard, so it was left for the owner (section 12).
- Contact emails: `src/config/contact.ts` records that `founder@nextwise.com` and `co-founder@nextwise.com` are verbatim from the CIUX-01 brief and that the `.com` domain is intentional. Not changed. The same file notes that mailbox delivery was never verified from code.

## 9. Duplicate domains

| Address | Finding |
|---|---|
| `nextwise-world-sta.vercel.app` | serves production in full, was indexable. Canonical tags already pointed to `www`. Now also sends `noindex` on this host |
| `nextwise-world.vercel.app` (project `nextwise-world`) | answers 500 (`MIDDLEWARE_INVOCATION_FAILED`). No content to index. Left alone |
| `nextwise-kappa.vercel.app` (project `nextwise`) | no deployment reachable. Left alone |

Preview deployments already receive a noindex header from Vercel. No project, domain or setting was changed in Vercel.

## 10. Tests and regression

| Check | Baseline `4d09e58` | This release |
|---|---|---|
| Vitest | 3,613 pass, 8 fail | 3,639 pass, the same 8 fail |
| TypeScript (`tsc --noEmit`) | pass | pass |
| ESLint | 0 errors | 0 errors (6 warnings, none in changed files) |
| `next build` | pass | pass |
| `npm run verify:baseline` | fails on 17 files changed by Mobile V1.1 | fails on the same 17; none is a file of this release |

The 8 failing tests are the header and navigation baselines that already fail on production (awaiting the owner's re-lock since Mobile V1.1). None was edited.

New tests: `src/config/seo-geo-v1.test.ts`, 26 tests (ads.txt, sitemap, robots, career metadata, catalogue canonicals, structured data, host header).

Three existing tests were updated because they pinned the old behaviour this release was asked to change. Each still checks the same intent:

- `careers-reference-audit.test.ts`: filtered views must stay canonical to `/careers` (now checked through the helper, with five cases).
- `book-counselling-reference-audit.test.ts`: the search description spelling, "Nextwise".
- `launch-mode.test.ts`: `/careers/a-z` added to the declared public routes.
- `seo.test.ts`: brand spelling in the expected title, and the sitemap mock.

Design-lock evidence, baseline build against release build, same machine:

- Compiled stylesheets: 10 files, byte-identical.
- Visible HTML (scripts and head removed) of 29 pages, including home, pricing, Career Intelligence, universities, sign-in and the not-found page: 27 identical. The two that differ are `/careers` and `/careers?page=2`, by the one added sentence.
- No file in the UI baseline manifest, the homepage guard, pricing, payments, authentication, Supabase policies or migrations was edited. No database migration.

HTTP checks on the built site (local, against a stand-in database of three careers):

| Request | Result |
|---|---|
| `/ads.txt` | 200 `text/plain`, the one record |
| `/robots.txt`, `/sitemap.xml` | 200; sitemap has career entries with `lastmod` |
| `/careers`, `/careers?page=2`, `/careers/a-z`, `/careers/data-scientist` | 200; canonicals and titles as in section 1 |
| `/careers/nope` | 404 |
| `/universities/example` (anonymous) | 200 locked preview, `noindex, nofollow` |
| `/dashboard` (anonymous) | 307 to sign-in |
| any page with `Host: nextwise-world-sta.vercel.app` | `X-Robots-Tag: noindex, nofollow` |
| the same page with `Host: www.nextwise.world` | no such header |

Not done here: the Playwright visual suite (`verify:visual`; no browser in the build session), any real-device check, Google's Rich Results Test (needs a public URL), and any check against the production database. These belong to the Preview step.

## 11. Files changed

New: `public/ads.txt`, `.gitattributes` (one rule: Unix line endings for ads.txt), `src/app/(site)/careers/a-z/page.tsx`, `src/lib/seo/career-metadata.ts`, `src/lib/seo/careers-list-metadata.ts`, `src/config/seo-geo-v1.test.ts`, this folder.

Edited: `next.config.ts`, `src/app/sitemap.ts`, `src/config/seo.ts`, `src/lib/seo/structured-data.ts`, `src/lib/supabase/careers.ts` (one added read-only query), `src/lib/launch/launch-mode.ts` (one allowed path), `src/app/(site)/layout.tsx` (metadata only), `src/app/(site)/careers/page.tsx`, `src/app/(site)/careers/[slug]/page.tsx` (metadata and breadcrumb data), `src/app/(site)/abroad/page.tsx`, `src/app/(site)/career/page.tsx`, `src/app/(site)/book-counselling/page.tsx` (description spelling), `src/app/(site)/profile/onboarding/page.tsx` (noindex), `src/app/global-not-found.tsx` (title spelling), and the four tests in section 10.

## 12. Waiting on the founder

1. **ads.txt line**: confirm it matches the AdSense account before production.
2. **The one visible change**: approve the "See every career, A to Z." sentence and the `/careers/a-z` page on the Preview.
3. **Homepage search description** still says "NextWise". Changing it means editing a hash-pinned file and re-pinning the guard, as was done for Mobile V1.1.
4. **On-page brand spelling** ("NextWise" in the footer and copy): a separate, visible change if wanted.
5. **Universities and courses in search**: only possible if some university content is made public. A product decision.
6. **Salary data**: needs a licensed source.
7. **Contact mailboxes**: confirm `founder@nextwise.com` and `co-founder@nextwise.com` receive mail.
8. **After production**: in Search Console, resubmit the sitemap and inspect `/careers/a-z` and two career pages; in AdSense, re-check ads.txt status. Indexing and AdSense approval are decided by Google and are not guaranteed by any of this.
