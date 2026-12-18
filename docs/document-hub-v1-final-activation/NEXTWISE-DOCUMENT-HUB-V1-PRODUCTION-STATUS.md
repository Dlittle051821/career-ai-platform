# NEXTWISE DOCUMENT HUB V1.0 — PRODUCTION STATUS

## State: **CODE DEPLOYED — ACTIVATION BLOCKED**

18 Dec 2026. The Document Hub code is in production (`cf0bf37`, `dpl_CyY9ByfaSS9tMWMEE8PJSswvox9r`) with the switch
off, so students and staff see nothing of it. QA's database is now ready and verified against the real QA
endpoints. Production activation is blocked by three things that need you; nothing was bypassed to show the interface.

| Blocker | Why it blocks | What unblocks it |
|---|---|---|
| 1. No scanner host | uploads open only with a live scanner heartbeat; without a scanner no file can ever be opened | approve a hosting option (≈ €7–20/month, `scripts/document-hub/deploy/README.md` §2) and give the host the QA, then production, service-role key |
| 2. Production backup not confirmed | the brief requires a confirmed backup before any production migration; backups are not visible to the tools in this session | confirm the latest Supabase backup/PITR and take the dumps in activation stage 4.1 |
| 3. Privacy/retention undecided | production uploads must stay disabled until decided | complete `NEXTWISE-DOCUMENT-HUB-PRIVACY-DECISION-SHEET.md` |

Also pending: pushing the release branch (GitHub push is not available from this session) — the Windows installer
in the package does it from your machine.

## What was done in this release

| Stage | Result |
|---|---|
| Baseline | production commit `cf0bf37425313fb06f7a2c85c450de1756cd06bb`, verified on Vercel |
| Environment mapping | production bundle → `bwlkxunujngksibfzzfv`; release Preview → `ynwzijulzksmrcwdhudv` (QA) |
| Scanner defect | no scan timeout → worker could hang forever; fixed (timeout + error verdict + status file + exit codes) |
| Scanner operations | health check (local + remote + webhook), systemd units with auto-restart and a 5-min health timer, clamd limits, host installer, Dockerfile (untested), cost options |
| Student status message | after 20 min pending: "taking longer than usual — you don't need to upload it again" (text only) |
| QA migration 0027 | applied; preflight 8/8, postconditions 13/13, schema fingerprint identical to the verified file |
| QA buckets | `document-quarantine`, `student-documents` private, 25 MB, PDF/JPEG/PNG |
| Real QA tests | 30/30 executed checks pass (Auth + PostgREST + Storage); stale-heartbeat gate pass; 22 checks NOT EXECUTED (need the scanner) |
| Local verification | 49/49 full suite with real ClamAV (twice); 21/21 scanner failure tests; DB suites 12/12 + 52/52; tsc clean; vitest unchanged (13 inherited failures) |
| Production database | read-only preflight 8/8 pass; existing storage policies cannot reach the new buckets; **nothing applied** |
| Production web | unchanged; public pages 200, protected 307 → login, apex 308 → www |
| QA state left behind | uploads disabled; heartbeat stale and labelled as a manual test value; 6 synthetic `qa-dh-…@nextwise.test` accounts; 2 pending test files, 1 draft letter |

## Live acceptance test (38 steps) — run after activation stage 8

Status today: **0 of 38 executed in production** (activation not done). The "Pre-checked" column shows what has
already been proven elsewhere.

| # | Step | Expected | Pre-checked |
|---|---|---|---|
| 1 | Open www.nextwise.world and nextwise.world | 200 / 308 → www | yes, prod 18 Dec |
| 2 | Production deployment commit = release commit; switch value `on` in the bundle | match | — |
| 3 | Anonymous `/studio/documents` | 307 → login | yes, prod (switch off) |
| 4 | Admin: scanner heartbeat < 2 min, engine "ClamAV …" | fresh | — |
| 5 | Admin: uploads enabled | true; `uploads_open` true | QA gate logic |
| 6 | Student signs in, opens Documents from Studio | Hub loads, checklist matches profile | QA P1/P3 |
| 7 | Checklist for a Bachelor's student going to Germany | transcripts first-review, APS for applications, no passport before applications | QA P3 |
| 8 | Upload a clean synthetic PDF on desktop | progress → "security check running" | QA U01/U02 |
| 9 | Within ~1 min the file opens in preview | preview + download work | rehearsal U03/U04 |
| 10 | Upload the same type again while pending | refused: "still being checked" | DB suite |
| 11 | Upload a `.exe` renamed to `.pdf` | refused in the dialog / rejected by scanner | F05 |
| 12 | Upload a 30 MB file | refused (25 MB limit) | DB suite, bucket limit |
| 13 | Upload EICAR (synthetic test string) | rejected, never openable, student notified | F03, rehearsal U05/N21 |
| 14 | Wait 3 min, open an old signed link | refused (expired) | rehearsal N15 |
| 15 | Second student cannot open the first student's file (RPC + storage) | refused | rehearsal N13B |
| 16 | Public URL of a stored object | 4xx | rehearsal N14 |
| 17 | Assigned counsellor sees the student's documents | panel shows files | QA A00 |
| 18 | Counsellor marks under review | status changes | rehearsal R01 |
| 19 | Counsellor requests a replacement with a reason | student sees the note + one notification | rehearsal R02 |
| 20 | Student uploads a new version | v2 current, v1 kept | rehearsal R03/R04 |
| 21 | Counsellor accepts for counselling | "Accepted" — labelled as counselling-only, not official verification | DB suite |
| 22 | Unassigned counsellor | no access, RPC refused | QA N18/N26 |
| 23 | Finance user | no Document Hub access | QA N05 |
| 24 | Deactivated counsellor | loses access immediately | rehearsal N25 |
| 25 | Counsellor drafts a conditional offer letter linked to the application | draft; student sees nothing | QA S01/S02 |
| 26 | Publish with wrong student confirmation | refused | QA N22 |
| 27 | Publish before scan finished | refused | QA S03 |
| 28 | Publish after scan | student sees letter with university, programme, issuer | rehearsal S06 |
| 29 | Publish twice | no duplicate, exactly one notification | rehearsal S04 |
| 30 | Application stage/decision before and after publishing | unchanged | QA N23 (draft), rehearsal N23 |
| 31 | Admin withdraws the letter | student loses access; history kept | rehearsal S07 |
| 32 | Stop the scanner 11 min | uploads close for students and staff; alert received | QA gate, F19/F20 |
| 33 | Start the scanner | pending files processed; uploads reopen | F suite |
| 34 | Audit trail for the test student | upload, scan, review, open, publish, withdraw rows; no file names | QA evidence query |
| 35 | Mobile 375 px: upload from Files / Photos / Camera; preview full screen; page scrolls natively | pass | responsive report (layout only) |
| 36 | Desktop 1280/1440/1920 visual check of Hub and Counsellor Studio panel | matches approved design | responsive report (message only) |
| 37 | Homepage, pricing, payments (UPI), auth, Career Intelligence, application documents unchanged | unchanged | prod pages 200 |
| 38 | Remove the production test documents' student account or mark it test-only; uploads stay enabled only if privacy sheet approved | clean state | — |

## Failure and recovery plan
See `NEXTWISE-DOCUMENT-HUB-ACTIVATION-INSTRUCTIONS.md` → "Recovery and rollback". Short version: any problem →
`uploads_enabled = false` (instant) and/or switch `off` + redeploy, or Vercel Instant Rollback to
`dpl_CyY9ByfaSS9tMWMEE8PJSswvox9r`. Never roll the database back once documents exist; never delete or expose
documents during recovery.

## Not done by design / limits of this session
- Production migration, buckets and switch: held (blockers above).
- Scanner against QA: no host and no QA service-role key available here.
- Browser UI on real QA: switch is off on QA Preview; not turned on before the scanner exists.
- Two actions were refused by this session's safety checks and not retried another way: running a local PostgREST
  binary / building supabase/storage, and downloading PowerShell into the workspace. They can be requested again by
  naming the action.
