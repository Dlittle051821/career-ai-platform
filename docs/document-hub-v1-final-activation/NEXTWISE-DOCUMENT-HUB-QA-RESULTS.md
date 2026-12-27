# Document Hub V1.0 — QA Results, Security Tests and Test Matrix

A test is marked PASS only if it was executed and its evidence is in `evidence/`. "NOT EXECUTED" means exactly that.

## 1. Where each kind of test ran

| Suite | Target | Executed | Result | Evidence |
|---|---|---|---|---|
| A. Real-endpoint suite, no-scanner mode | **real QA** `ynwzijulzksmrcwdhudv` — Supabase Auth (password sign-in), PostgREST RPC/table API, Storage API | 18 Dec 2026, 07:15 UTC | **30 PASS, 0 FAIL, 22 NOT EXECUTED** (need a scanned file) | `evidence/qa-real-endpoints-no-scanner.json` |
| B. Stale-heartbeat gate | real QA, heartbeat backdated 11 min, admin switch still on | 18 Dec 2026 | PASS — snapshot `uploads_open=false`, upload refused `55000 Document uploads are not open yet.` | `evidence/qa-stale-heartbeat-gate.json` |
| C. Migration checks | real QA | 18 Dec 2026 | preflight 8/8, postconditions 13/13, fingerprint 10/10 identical | SQL in `supabase/migrations-proposed/document-hub-v1/activation/` |
| D. Full real-endpoint suite (49 checks) incl. real ClamAV scanning | local Supabase stand-in (real Postgres + 0001–0022 + 0027; PostgREST/Storage emulated) with the real worker and real clamd | 17 Dec 2026, twice on fresh databases | 49/49 PASS both times | `evidence/local-standin-rehearsal-49.json` |
| E. Scanner self-test + failure tests | real ClamAV 1.5.5 + worker, local stand-in | 17 Dec 2026 | 21/21 PASS | `NEXTWISE-DOCUMENT-HUB-SCANNER-TEST-REPORT.md` |
| F. Database security suites | disposable local Postgres 16 | 17 Dec 2026 | Document Hub 12/12 tests (174 assertions); CC-25/26 52/52 | `npm run test:db-document-hub`, `npm run test:db-security` |
| G. Unit tests / types / lint | repository | 17 Dec 2026 | vitest 3648 pass, 13 fail — **identical with and without this release's changes** (inherited); tsc 0 errors; eslint clean on changed paths | console |
| H. Responsive check of the changed message | production build of this release against the local stand-in | 18 Dec 2026 | 11/11 widths: message visible, no horizontal overflow | `NEXTWISE-DOCUMENT-HUB-RESPONSIVE-QA-REPORT.md` |

Why 22 real-QA checks were not executed: they need a file the scanner has passed or rejected, and no scanner can run
against QA until a host exists and holds QA's service-role key (the tools available here expose neither). Nothing was
marked clean by hand — QA has 0 clean files.

## 2. Test matrix — real QA (suite A)

| ID | Description | Expected | Actual | Result |
|---|---|---|---|---|
| P1 | student A can load their Hub | snapshot | accepted | PASS |
| P2 | uploads are open (admin switch on + live scanner heartbeat) | uploads_open = true | true | PASS |
| P3 | checklist comes from the profile (Bachelor's transcripts, APS for Germany) | both present | class_10_marksheet,class_12_marksheet,bachelors_transcript,cv,passport,class_10_certificat | PASS |
| N01 | anonymous cannot call the Hub API | permission denied | 42501 permission denied for function document_hub_get_mine | PASS |
| N02 | anonymous cannot list stored documents | error or empty | accepted 0 | PASS |
| N03 | student cannot use the admin uploads switch | refused | 42501 Only an admin can change this setting. | PASS |
| N04 | student cannot impersonate the scanner | refused | 42501 permission denied for function document_hub_scanner_heartbeat | PASS |
| N05 | finance-only staff cannot load a student's documents | Document not found / refused | P0002 Student not found. | PASS |
| N06 | student cannot upload to an unreserved quarantine path | storage RLS refusal | AccessDenied new row violates row-level security policy | PASS |
| N07 | nobody can upload straight into the clean bucket | storage RLS refusal | AccessDenied new row violates row-level security policy | PASS |
| N08 | another student cannot upload into A's reserved path | storage RLS refusal | AccessDenied new row violates row-level security policy | PASS |
| U01 | student uploads to their reserved path through the Storage API | accepted | accepted | PASS |
| N09 | a reused reservation cannot overwrite the stored file (upsert) | refused | AccessDenied new row violates row-level security policy | PASS |
| U02 | finalise records the file, pending scan; retry returns the same file | same id, pending | accepted | PASS |
| N10 | a pending (unscanned) file cannot be opened | Document not found. | P0002 Document not found. | PASS |
| N11 | quarantine is not listable/readable, even by the uploader | error or empty | accepted | PASS |
| N12 | no signed link for a quarantined file | refused | NoSuchKey Object not found | PASS |
| N16 | a student cannot review/approve their own document | refused | P0002 Document not found. | PASS |
| N17 | a student cannot change review state through the table API | permission denied | 42501 permission denied for table student_documents | PASS |
| N18 | an unassigned counsellor cannot review | refused | P0002 Document not found. | PASS |
| R00 | the assigned counsellor cannot review a file that has not passed the scan | 55000 refused | 55000 This file has not passed the security check yet. | PASS |
| A00 | the assigned counsellor can load the student's Document Hub (pending file listed) | snapshot with the pending file | accepted | PASS |
| N20 | caseload ownership cannot be reassigned (CC-25 guard) | refused | 42501 The student on a caseload record cannot be changed. | PASS |
| P4 | counsellor can see the student's QA application | 1 application | accepted | PASS |
| S01 | staff drafts an offer letter linked to the application (upload through Storage) | accepted | accepted | PASS |
| S02 | the student cannot see the draft | 0 shared |  | PASS |
| N26 | an unassigned counsellor cannot publish another counsellor's student's letter | refused | P0002 Document not found. | PASS |
| N22 | publishing requires confirming the correct student | refused | 22023 Confirm the student who should receive this document. | PASS |
| S03 | cannot publish while the letter is still pending its scan | 55000 refused | 55000 The file has not passed the security check yet. | PASS |
| N23 | drafting/attempted publishing does not change the application | unchanged | {"stage":"preparing","decision_status":"pending","offer_type":null} | PASS |
| U03 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| U04 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N13B | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N13D | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N13F | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| A01C | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| A01X | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N14 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N15 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| R01 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N19 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| R02 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| R03 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| R04 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| U05 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N21 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| S04 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| S05 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| S06 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N24 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| S07 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |
| N25 | needs a file the scanner has passed or rejected | - | NOT EXECUTED — no scanner attached to this project | NOT EXECUTED |

Corrective actions: none needed for executed tests (no failures). For the 22 not executed: run
`node scripts/document-hub/qa/verify-real-endpoints.mjs --out qa-full.json` (without `QA_NO_SCANNER`) once the QA
scanner is running — it executes all 49 checks.

## 3. The existing 24-step QA checklist (docs/platform-enhancement-v1/NEXTWISE-QA-SETUP-INSTRUCTIONS.md §5)

The browser UI has not been run against real QA: the QA Preview deployment has the Document Hub switch off and the
switch must not be turned on before the scanner exists. API-level equivalents were run where possible.

| # | Step | Real QA | Evidence / note |
|---|---|---|---|
| 1 | A opens the Hub, checklist correct | API PASS (P1, P3); UI NOT EXECUTED | checklist from DB rules matches the profile |
| 2 | A uploads a transcript → security check → preview | PARTIAL: upload + pending PASS (U01, U02, N10); preview NOT EXECUTED | needs scanner |
| 3 | renamed.pdf refused in the dialog | NOT EXECUTED on QA (browser check) | worker rejects it too: F05 |
| 4 | big.pdf refused | NOT EXECUTED on QA (uploads closed); DB refusal covered by suite F test 5; bucket 25 MB limit verified on QA | postconditions |
| 5 | EICAR rejected, never openable, A notified | NOT EXECUTED on QA | F03; rehearsal U05/N21 |
| 6 | active.pdf rejected | NOT EXECUTED on QA | F04 |
| 7 | signed link expires | NOT EXECUTED on QA | rehearsal N15 |
| 8 | B cannot open A's file (RPC) | PARTIAL: pending file refused to its owner (N10); cross-student NOT EXECUTED | rehearsal N13B |
| 9 | B cannot sign A's object | NOT EXECUTED on QA | rehearsal N13B |
| 10 | anonymous public URL refused | PARTIAL: anonymous listing refused (N02); public-URL on a stored object NOT EXECUTED | buckets private (postconditions) |
| 11 | A cannot write a random quarantine path | **PASS** (N06) | |
| 12 | upsert over a reserved path refused | **PASS** (N09) | |
| 13 | C requests a replacement, A sees note + notification | NOT EXECUTED (R00: review correctly refused while pending) | rehearsal R01, R02 |
| 14 | A uploads a new version, history kept | NOT EXECUTED | rehearsal R03, R04 |
| 15 | D (unassigned) has no access | **PASS** API (N18, N26); UI NOT EXECUTED | |
| 16 | C drafts a conditional offer; A sees nothing | **PASS** (S01, S02) | |
| 17 | C publishes; one notification | NOT EXECUTED (S03: publish correctly refused while pending; N22 recipient confirmation PASS) | rehearsal S04, S05 |
| 18 | publish twice → no duplicate | NOT EXECUTED | rehearsal S04 |
| 19 | application unchanged | **PASS** for draft + refused publish (N23) | rehearsal N23 after publish |
| 20 | X withdraws | NOT EXECUTED | rehearsal S07 |
| 21 | scanner stopped 11 min → uploads close | **PASS** (suite B) | |
| 22 | finance has no access | **PASS** API (N05); UI NOT EXECUTED | |
| 23 | mobile 375 px upload/preview/scroll | NOT EXECUTED on QA; responsive layout checked locally (suite H) | |
| 24 | existing features unchanged | **PASS** on production: `/`, `/pricing`, `/login`, robots, sitemap 200; protected routes 307 → login; production commit unchanged | |

## 4. Security test report (mandatory negative tests)

| Threat | Control | Tested on real QA | Tested locally |
|---|---|---|---|
| Anonymous access to Hub data | no anon grants; functions check `auth.uid()` | N01, N02 PASS | F suite |
| Student acting as admin / scanner | role checks inside functions; scanner functions service_role only | N03, N04 PASS | F suite |
| Upload outside one's own reservation | storage INSERT policy bound to open, unexpired intent of the caller | N06, N08 PASS | rehearsal |
| Writing straight into the clean bucket | no INSERT policy for `student-documents` | N07 PASS | rehearsal |
| Overwriting a stored upload | no UPDATE policy (upsert refused) | N09 PASS | rehearsal |
| Opening an unscanned / rejected file | `open_file` requires clean + clean bucket; storage read policy repeats the rule | N10, N11, N12 PASS | rehearsal N21 |
| Cross-student access | `staff_can_access` / owner checks in RPC and storage | finance N05 PASS; others need a clean file | rehearsal N13B/D/F |
| Self-approval / direct table writes | no table grants; review requires staff access | N16, N17 PASS | rehearsal |
| Unassigned or inactive counsellor | active assigned counsellor only | N18, N26 PASS | rehearsal N25 |
| Caseload hijack (CC-25) | immutable `student_user_id` trigger | N20 PASS | F suite test 1 reproduces the hole on 0001–0022 |
| Wrong-recipient publication | publish requires confirming the student id | N22 PASS | rehearsal |
| Publishing an unscanned letter | publish requires a clean current file | S03 PASS | rehearsal |
| Scanner down but uploads continue | DB gate: heartbeat < 10 min | suite B PASS | F19 |
| Service-role key exposure | key only on scanner host; never in Vercel / NEXT_PUBLIC / repo / logs | Vercel env keys checked; production bundle has no secret patterns | F21 (key never printed) |
