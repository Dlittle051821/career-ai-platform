# Nextwise — Next Development Phase Roadmap

Read-only audit, 15 Dec 2026. Sources: the repository (`origin`, 30 remote branches, ancestry checked against the
live commit), Vercel (production deployment list), the project's release records, and the code at the live
commit. Nothing was implemented for this roadmap. Where a status cannot be verified from here it says so.

## 1. Where things stand

**Live in production** (`8e6d896`, `dpl_31CFJVuZK5aFSpzU64tsCPdsAhnq`, both domains): homepage V5.4 with Mobile
Native Scroll; CIUX header; Career Explorer V5; Career Intelligence V2 (free assessment, paid report gate);
University Discovery V3 (free destinations, Verified directory); Pricing V3.1 (paid checkout switched off);
Student Studio; Counsellor Studio (caseload, discovery sessions, recommendations, tasks, verifications); admin
modules (students, applications, documents review, submissions, payments, invoices, refunds, CRM, content,
audit log). Application code for NW07/NW09 is in the live build.

**Developed, pushed, not deployed** (remote branches not contained in production):

| Branch | Commit | Content |
|---|---|---|
| `feature/payment-v1-upi-production-ready` | `014faa5` | UPI checkout, invoices/receipts, reconciliation; proposed migration not applied |
| `feature/nextwise-seo-geo-v1` | `88cf749` | ads.txt, sitemap fixes, A–Z careers, vercel.app noindex |
| `release/nextwise-mobile-v13-approved` | 2 commits not in production | Mobile V1.3 fluid interactions (overlaps the now-live Native Scroll; needs a re-basing review before any use) |
| `release/v5-4-homepage`, `release/seo-fix01-safe-20261103`, `baseline/v563-lock` | — | older single commits, superseded or lock-only |

**Developed, not pushed** (per release records; not on `origin`): University Discovery V4.1 (`f7c1350`),
Analytics GA4/GTM V1 (`f0fd25a`), and this release — Platform Enhancement V1.0 (homepage performance + Document Hub).

**Database**: production is at 0001–0022 plus the v562 0024 release script per records. Proposed and **not
applied** (per records; not verifiable from here): CC-25 0023 r2, CC-26 0025/0026, NW-F01, NW01, NW05, NW06,
CE V5 saved items, Payment V1, Document Hub 0027. Applied per records: the Pricing V3 catalogue and the University
Discovery V3 access migration. Whether NW07/NW09 SQL is in production is
the open question A7.

## 2. Milestones

Priority: **P0** safety/stability, **P1** core student and counselling journeys, **P2** operations, **P3** growth.
Complexity: S (≤2 days), M (≤1 week), L (>1 week).

### P0 — Critical

| ID | Module | Current Status | Remaining Work | Dependencies | Priority | Complexity | Acceptance Criteria |
|---|---|---|---|---|---|---|---|
| P0-SEC-01 | Security / RLS | CC-25 0023 r2, CC-26 0025 written and tested locally; not applied. Staff over-privilege (self-claim, inactive counsellor scope) present in production schema per CC-26 | Run read-only preflight on production; apply on QA; tests; apply on production | Founder approval A1/A2; QA project | P0 | M | CC-25 89/89 and CC-26 suites pass against QA; preflight shows no self-claim access; production postconditions pass |
| P0-SEC-02 | Security / documents | `application_documents` uploads (0018) have no malware scan; files downloadable immediately | Route application-document uploads through the Document Hub quarantine/scan path, or add a scan status to 0018 files | P0-DH-01 scanner running | P0 | M | an EICAR upload on an application is never downloadable; existing files flagged for back-scan |
| P0-SEC-03 | Security | `anon` can execute some internal RPCs (CC-25 finding); 0024 stopgap exists | Confirm 0024 is applied in production (records say the v562 script exists); otherwise apply | P0-SEC-01 preflight | P0 | S | `has_function_privilege('anon', …)` false for all listed functions |
| P0-SEC-04 | Security | NW07 presence in production unknown (A7) | Run the CC-26 preflight classification on production and record the answer | founder runs SQL | P0 | S | written answer with counts; follow-up item created if present |
| P0-DH-01 | Document Hub | Scanner worker built and unit-tested; no host | Provision a small VM/container with ClamAV, service-role key as secret, systemd unit, alerting on missing heartbeat | Supabase access | P0 | S | self-test passes; heartbeat < 10 min; EICAR rejected end-to-end on QA |
| P0-DH-02 | Document Hub | 0027 tested on disposable local DBs (174/174) | Apply on QA; run the 24-step QA checklist incl. real Storage API tests | QA project | P0 | S | all QA items pass; evidence recorded |
| P0-DH-03 | Document Hub | Not deployed | Production migration with backup, staged switch (off → staff → on) | P0-DH-01, P0-DH-02, privacy approval | P0 | S | Phase 8 checklist in deployment instructions all ticked on both domains |
| P0-DH-04 | Privacy | Retention, deletion, export decisions open | Founder + legal decide retention periods and access policy; publish notice text | — | P0 | S | written decision; upload notice updated if needed |
| P0-DH-05 | Privacy | No self-service export/delete of documents | Admin tool to export a student's documents (ZIP) and to delete them with audit | P0-DH-04 | P0 | M | export contains all versions; deletion removes storage objects and rows, leaves an audit entry |
| P0-OPS-01 | Backups | Supabase backups not verified from here | Confirm PITR/daily backups on production; one documented restore rehearsal on QA | Supabase access | P0 | S | restore of QA from backup succeeds; RPO/RTO written down |
| P0-OPS-02 | Monitoring | Vercel runtime errors only, checked by hand | Error alerting (Vercel/Sentry-type) for production; scanner heartbeat alert | — | P0 | S | an induced error alerts within 5 minutes |
| P0-LEGAL-01 | Legal | Privacy, Terms, Refund pages are drafts "under legal review" | Legal review and approval; remove the draft badge | lawyer | P0 | S | approved text live; approver recorded in `config/legal.ts` |

### P1 — Core product

| ID | Module | Current Status | Remaining Work | Dependencies | Priority | Complexity | Acceptance Criteria |
|---|---|---|---|---|---|---|---|
| P1-PAY-01 | Payments | Payment V1 pushed, not deployed; checkout off | Razorpay test-mode run with real test keys on QA | QA; merchant keys | P1 | S | test UPI QR and Intent settle exactly once; reconciliation works |
| P1-PAY-02 | Payments / GST | All plans `tax_status = unconfigured`; NW01 pending | Seller legal name, address, GSTIN, tax treatment; apply NW01 | founder + accountant | P1 | S | G1–G12 acceptance tests pass on QA |
| P1-PAY-03 | Payments | — | Production migration, webhook URL, cron, switches | P1-PAY-01/02, P0-SEC-01 | P1 | M | one real ₹1 test plan purchase end-to-end on production, refunded |
| P1-PAY-04 | Payments | Cards/netbanking shown "Coming soon" | Enable after UPI is stable | P1-PAY-03 | P1 | M | each method settles once in test mode |
| P1-DH-01 | Document Hub | Staff panel on counsellor/admin student pages | Caseload list column "documents waiting for review"; filter | P0-DH-03 | P1 | S | counsellor sees waiting counts on the caseload page |
| P1-DH-02 | Document Hub | In-app notifications only | Email notification for published admission documents and replacement requests (no file links) | outbound email verified | P1 | S | one email per event, dedupe holds on retry |
| P1-DH-03 | Document Hub / Applications | Two document systems (Hub and application documents) | Let staff attach a Hub document to an application checklist instead of a second upload | P0-SEC-02 | P1 | M | an accepted Hub transcript satisfies the application requirement without re-upload |
| P1-DH-04 | Document Hub | Visual comparison to the approved video not completed | Frame-by-frame screenshots at the video's states against a seeded QA student | P0-DH-02 | P1 | S | report with side-by-side images; deviations listed and approved |
| P1-UNI-01 | University Discovery | V4.1 built, not pushed | Install, push, Preview, approve, deploy | GitHub link | P1 | S | `/universities` on both domains serves V4.1; directory users keep the directory |
| P1-UNI-02 | University Discovery | 100+ institutions without verified campus photos (per V4.1 records: 116 licensed) | Finish photo licensing for the remaining 4 | — | P3 | S | every card has a licensed photo or a documented fallback |
| P1-CI-01 | Career Intelligence | Paid report gate live; counsellor approval flow depends on NW07/NW09 state | Confirm NW07/NW09 production state (P0-SEC-04) then complete counsellor approval of reports | P0-SEC-04 | P1 | M | a counsellor-approved report is visible to the student only after approval |
| P1-STU-01 | Student Studio | Profile save non-atomic (CC-24 D19) | Single transaction for profile sections | — | P1 | S | concurrent saves never leave partial sections |
| P1-STU-02 | Student Studio | Application tasks need NW06 | Apply NW06 on QA → production; student task list | P0-SEC-01 | P1 | M | tasks visible to student and counsellor with RLS tests |

### P2 — Operational efficiency

| ID | Module | Current Status | Remaining Work | Dependencies | Priority | Complexity | Acceptance Criteria |
|---|---|---|---|---|---|---|---|
| P2-CS-01 | Counsellor Studio | No appointment scheduling beyond discovery-session booking | Counselling appointments with calendar invite | — | P2 | M | book, reschedule, cancel; both parties see it |
| P2-CS-02 | Counsellor Studio | Communication through email outside the product | In-app message thread per student (staff ↔ student) | P0-DH-04 policy | P2 | L | messages persisted with RLS; notification on new message |
| P2-CS-03 | Counsellor Studio | No workload view | Caseload dashboard: open reviews, overdue tasks, stale students | P1-DH-01 | P2 | M | counts match the database |
| P2-NOT-01 | Notifications | Hub notifications only; bell replaced only when the Hub is on | Generalise `student_notifications` for application and payment events | P0-DH-03 | P2 | M | events from 3 modules appear in one bell |
| P2-ADM-01 | Admin | Document Hub settings via SQL | Admin page: uploads on/off, scanner status, rejected files list | P0-DH-03 | P2 | S | toggles audited; scanner status shows last heartbeat |
| P2-QA-01 | Test automation | Inherited failing tests (8 baseline locks + content locks) | Owner re-pins the approved baselines; CI runs vitest + db security suites on every push | owner decision | P2 | S | CI green on the release branch; no inherited failures |
| P2-QA-02 | Test automation | No WebKit/real-device runs from build sessions | Scheduled Playwright WebKit/Firefox run on Preview; one real iPhone and one low-end Android pass per release | — | P2 | M | report per release |
| P2-OPS-01 | Repository | `supabase/.temp` tracked (CC-24 D18) | Remove from git, add to `.gitignore` | — | P2 | S | not tracked |

### P3 — Growth

| ID | Module | Current Status | Remaining Work | Dependencies | Priority | Complexity | Acceptance Criteria |
|---|---|---|---|---|---|---|---|
| P3-SEO-01 | SEO/GEO | V1 pushed, not deployed; ads.txt missing in production | Founder confirms ads.txt line; Preview; deploy | — | P3 | S | `/ads.txt` 200 on both domains; sitemap valid |
| P3-SEO-02 | SEO | Universities/courses absent from sitemap by product decision (Verified gate) | Decide whether public institution pages should be indexable | product decision | P3 | M | decision recorded; if yes, public pages + sitemap entries |
| P3-AN-01 | Analytics | GA4/GTM V1 built, not pushed; consent text pending | Founder + lawyer approve consent text (minors); GTM/GA4 setup; Preview | P0-LEGAL-01 | P3 | S | no request before consent on Preview; events in DebugView |
| P3-UNI-01 | University data | Germany, Netherlands, Ireland, France datasets prepared (records) | Import reviewed datasets; extend to further destinations | data review | P3 | L | per-country counts match the reviewed files |
| P3-HOME-01 | Homepage | Portrait rights undocumented (CC-24 D21) | Commission or licence a model-released portrait | — | P3 | S | licence on file; image replaced without design change |

## 3. Suggested order for the next phase

1. P0-SEC-04 → P0-SEC-01/03 (staff access) — nothing else that touches student data should go live first.
2. P0-DH-01/02/03/04 — Document Hub to production behind the staged switch.
3. P0-OPS-01/02, P0-LEGAL-01 in parallel (mostly non-engineering).
4. P1-UNI-01 and P3-SEO-01 (small, already built), then P1-PAY-01→03.
5. P0-SEC-02 and P1-DH-03 (one document system), then the P2 operations items.

## 4. External blockers

GitHub not linked for build sessions (no push, no Preview from here); no Supabase access from build sessions;
no Vercel environment-variable access; Razorpay test keys and merchant confirmations; GST registration details;
legal review of privacy/terms/consent; scanner hosting; portrait rights.
