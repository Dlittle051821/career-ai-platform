# Document Hub V1.0 — Infrastructure Report

Release `NEXTWISE-DOCUMENT-HUB-V1-FINAL-ACTIVATION` · observed 17–18 Dec 2026 · every "current state" below was
read from the live system at that time, not assumed.

Projects (identified by ref and by the compiled Vercel bundles, not by display name):

| Role | Supabase ref | Display name | How verified |
|---|---|---|---|
| Production | `bwlkxunujngksibfzzfv` | "Nextwise Staging" (misleading name) | production bundle on www.nextwise.world calls this ref |
| QA | `ynwzijulzksmrcwdhudv` | "Nextwise-Development-QA" | release-branch Preview bundle calls this ref; all 11 accounts are `@nextwise.test` synthetic |

## Component table

| Component | Environment | State before this release | State now (observed) | Verification |
|---|---|---|---|---|
| Web app (Document Hub code) | Production | `cf0bf37` deployed (`dpl_CyY9ByfaSS9tMWMEE8PJSswvox9r`) | unchanged — `cf0bf37`, READY | Vercel deployment list; `/`, `/pricing`, `/login`, robots, sitemap 200; `/studio/documents` → 307 login; apex 308 → www |
| Feature switch `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB` | Production | absent (= off) | absent (= off) | Vercel env listing (keys only, no values decrypted) |
| Feature switch | Preview/QA | absent | absent | same |
| Release fixes (scanner timeout, health check, slow-scan message, deploy config) | — | — | committed on local branch `release/nextwise-document-hub-v1-final-activation`; **not pushed** (GitHub push is not available from this session) | git log; bundle in package |
| Migration 0027 | QA | not installed | **installed 18 Dec 2026** (Supabase migration record `0027_document_hub_v1`) | preflight 8/8 ok; built-in postconditions passed; postcondition script 13/13 ok; schema fingerprint identical to the verified file in 10/10 components |
| Migration 0027 | Production | not installed | **not installed** (held) | read-only preflight passes 8/8 — held because a production backup could not be confirmed (no tool access to backups), no scanner host, privacy decision open |
| CC-25 caseload guard | QA | absent | present, enabled (installed by 0027) | trigger check; real-API test N20 refused a caseload reassignment |
| CC-25 caseload guard | Production | absent | absent — **counsellors can still repoint their own caseload row** (reproduced on 0001–0022); fixed only when 0027 or CC-25 is applied | preflight |
| Bucket `document-quarantine` | QA | missing | private, 25 MB, PDF/JPEG/PNG | postcondition script; anonymous/student listing refused (N02, N11) |
| Bucket `student-documents` | QA | missing | private, 25 MB, PDF/JPEG/PNG; empty (no file has been scanned) | postcondition script; direct upload refused (N07) |
| Buckets | Production | missing | missing | preflight |
| Storage policies | QA | 0 Document Hub policies | exactly 2 (insert into own reserved quarantine path; read clean files the caller may open); no UPDATE/DELETE | postcondition script; no other policy touches the buckets |
| Storage policies | Production | 7 existing, all bucket-scoped to other buckets | unchanged | read-only check: none could reach the new buckets |
| Uploads admin switch (`uploads_enabled`) | QA | n/a | **false** (was true only during the test run, 07:14–07:2x UTC 18 Dec) | settings row |
| Scanner heartbeat | QA | n/a | stale; last value written **by SQL for a test**, labelled `MANUAL-QA-NO-SCANNER …` — no scanner has ever run against QA | settings row |
| Scanner worker + ClamAV | anywhere persistent | none | **none running** — no host exists | — |
| Scanner worker + ClamAV | build workspace | — | verified with real ClamAV 1.5.5 against a local Supabase stand-in (self-test + 21 failure tests) | `NEXTWISE-DOCUMENT-HUB-SCANNER-TEST-REPORT.md` |
| Scanner deployment config | — | `scanner.ts` only | systemd units (worker + 5-min health timer), clamd limits, env template, host installer, Dockerfile (untested), guide with costs | `systemd-analyze verify` clean (except node path absent in workspace) |
| Service-role key | Vercel | not present | not present (correct: the web app never needs it) | env key listing |
| Service-role key | scanner host | — | not provisioned (no host) | — |
| Alerting | — | none | `scanner-health.mjs --remote` + webhook, ready; no webhook configured | — |
| Synthetic QA accounts | QA | 5 older `qa-…@nextwise.test` | + 6 `qa-dh-…@nextwise.test` (2 students, 2 counsellors, admin, finance), password in the operator's private store only | real password sign-in through Auth API |
| QA test data | QA | none | 1 student document (pending), 1 draft offer letter (pending), 2 objects in quarantine, 0 clean files, 0 notifications | evidence query |
| Privacy/retention decision | — | open | **open** — production uploads must stay disabled | `NEXTWISE-DOCUMENT-HUB-PRIVACY-DECISION-SHEET.md` |

## Supabase security advisor (QA, after 0027)

Document Hub items only, all expected by design: 11 "RLS enabled, no policy" (tables are reached only through
checked SECURITY DEFINER functions — no client grants at all) and the 16 functions deliberately callable by signed-in
users (each checks the caller inside). No Document Hub function is callable by `anon`; none has a mutable search path.
The other advisor warnings (10 functions with mutable search_path, `pg_trgm` in public, anon-callable functions from
earlier releases, leaked-password protection off) pre-date this release and are listed in the next-phase roadmap.
