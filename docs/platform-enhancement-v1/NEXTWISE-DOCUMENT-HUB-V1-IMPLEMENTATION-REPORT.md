# Nextwise Document Hub V1.0 — Implementation Report

Release: NEXTWISE PLATFORM ENHANCEMENT V1.0, Changeset B
Baseline: `8e6d896fc7509818270a769cc9e076349474e650` (verified live production, `dpl_31CFJVuZK5aFSpzU64tsCPdsAhnq`)
Branch: `feature/nextwise-platform-enhancement-v1`

## Status in one paragraph

The Document Hub is implemented as real application code: database migration, private storage, row-level
security, server actions, student and staff interfaces, malware-scanning worker and tests. It is **not live**.
Production activation is blocked by three things outside this session (see §9): the release branch cannot be
pushed from here, there is no access to a QA or production Supabase project, and no malware scanner is running
yet. The code fails closed on all three: with the release switch off nothing changes for anyone, and even with
it on, uploads stay closed until an admin enables them **and** a scanner is sending heartbeats.

## 1. What was there before

| Existing capability | Reused / changed |
|---|---|
| `application_documents` (0018–0022): per-application student uploads, staff review, submission snapshots | Unchanged. It is tied to one application and feeds the submission workflow. The Hub is the student-level collection plus the staff-to-student channel, which did not exist. Two systems remain on purpose; merging them is roadmap item P1-DH-03. |
| Admin roles (`admin_roles`, `is_admin_role()`), counsellor directory, caseload (`admin_student_meta`) | Reused for every access decision. |
| `src/lib/notifications` | Builds outbound messages; it has no in-app store, so `student_notifications` is new. |
| Student Studio shell (`DashboardShell`), Studio hub, counsellor and admin student pages | Extended (see §5). |
| Approved prototype (`NEXTWISE-DOCUMENT-HUB-V1-PHASE1.zip`) | Its components were the starting point; every demo store, demo file and "Demo" mark was replaced with database bindings. |

## 2. Files

| Area | Files |
|---|---|
| Migration (not in `supabase/migrations/` on purpose) | `supabase/migrations-proposed/document-hub-v1/0027_document_hub_v1.sql`, `…_ROLLBACK.sql` |
| Security tests | `scripts/security/document-hub.db.test.mjs`, `scripts/security/fixtures/supabase-local-shim.sql` |
| Server | `src/lib/supabase/document-hub.ts`, `src/app/studio/documents/actions.ts`, `src/lib/document-hub/staff-actions.ts` |
| Shared logic | `src/lib/document-hub/{types,feature,file-check,presentation,browser-upload,scanner-core}.ts` |
| Student UI | `src/app/studio/documents/page.tsx`, `src/components/document-hub/{DocumentHub,FilePicker,PreviewDialog,useUploads,ui,StudioDocumentPrompt,DocumentNotificationBell}.tsx`, `document-hub.css` |
| Staff UI | `src/components/document-hub/{StaffDocumentsPanel,StaffDocumentsSection}.tsx` |
| Scanner worker | `scripts/document-hub/scanner.ts` |
| Unit tests | `src/lib/document-hub/document-hub.test.ts` |
| Shared code touched | `DashboardShell.tsx`, `src/app/studio/page.tsx`, `src/app/counsellor/students/[studentId]/page.tsx`, `src/app/admin/students/[id]/page.tsx`, `src/lib/admin/permissions.ts`, `src/types/database.ts`, `vitest.config.mts` |

Why the migration is in `migrations-proposed/`: the repository's existing DB security suites
(`cc25`/`cc26`) assert that `supabase/migrations/` contains exactly 0001–0022, and this repo keeps unapplied
work under `migrations-proposed/<name>/`. Keeping it there also means a `supabase db push` can never apply it
by accident. It is applied deliberately, by the steps in the deployment instructions.

## 3. Data model (0027)

| Table | Purpose |
|---|---|
| `document_hub_settings` | Single row. `uploads_enabled` (default **false**), max file size, scanner heartbeat. |
| `document_types` | 32 types (23 student, 9 staff). MIME types constrained to PDF/JPEG/PNG. |
| `document_requirement_rules` | 24 rules that build the checklist from the student's real profile. |
| `student_document_requirements` | Staff additions and waivers per student (optionally per application). |
| `student_documents` | One row per document slot: status, feedback, current file. |
| `document_files` | Every uploaded version, never deleted on replacement. Bucket, path, scan status, outcome. |
| `document_reviews` | Append-only review history. |
| `shared_documents` | Staff-shared documents with issuer, university, programme, application, uploader, dates, visibility. |
| `document_upload_intents` | 30-minute upload reservations (idempotent per request key). |
| `document_events` | Append-only audit trail (ids only, no file names). |
| `student_notifications` | In-app notifications, deduplicated, links restricted to Document Hub routes. |

### Checklist (spec §12)

`document_hub_checklist(student)` combines:

- qualifications held (`student_education`, or implied by `student_profiles.current_status`) and whether completed;
- intended qualification (the course level of the student's applications, else the next level);
- destinations (`student_study_preferences.preferred_study_destinations` and the countries of applied universities);
- study abroad (`study_abroad` yes/maybe, or a non-India destination);
- application stage (any application from *preparing* to *offer received*);
- staff requirements and waivers.

Stages: first counselling review, applications, later, optional. Examples verified in the security suite for a
Bachelor's student targeting a German Master's: first review = Class 10 + Class 12 marksheets, Bachelor's
transcripts, CV; applications = certificates, passport, English test (IELTS/TOEFL/PTE/Duolingo), SOP,
recommendation letters, motivation letter, APS certificate, one university form per application. No Bachelor's
degree certificate while the degree is ongoing; no Master's transcripts; passport never in first review. A
student with no education recorded gets no marksheet requests.

### Status model (spec §14)

| Shown | Source |
|---|---|
| Not uploaded | no document or no current file |
| Uploading | the browser transfer (upload reservation open) |
| Submitted | persisted, set by a student upload |
| Under review | persisted, staff |
| Accepted for counselling | persisted, staff — labelled everywhere as *not* an official verification |
| Replacement required | persisted, staff, with a 10–1000 character reason shown to the student |
| Superseded / Replaced after feedback | per file version (`document_files.outcome`) |

Allowed staff transitions (all others refused by the database):
submitted → under review | accepted | replacement required; under review → accepted | replacement required;
accepted → replacement required. Replacement required only moves when the student uploads a new version. A
review on an outdated file id is refused (`40001`).

## 4. Upload, scan and access flow

1. The student picks a file. The browser checks extension, size and the first bytes (signature).
2. Server action → `document_hub_create_my_upload`: re-checks the type is on **this** student's checklist, slot,
   variant, extension ↔ MIME, size, accepted status, no scan pending, rate limit (30/hour), uploads open.
   Returns a reservation with a random path `‹reservation-uuid›/‹random-uuid›` (no names or personal data).
3. The browser uploads straight to Supabase Storage (`document-quarantine`, private) with the student's own
   token. The storage policy only accepts the exact reserved path of an open, unexpired reservation of this user;
   no overwrite (`x-upsert: false`), no update or delete policies.
4. Server action → `document_hub_finalise_my_upload`: compares the stored object's size and type with the
   reservation, records version N (scan pending), marks the previous version superseded or replaced-after-feedback.
   Retrying returns the same file.
5. The scanner (outside Vercel) runs an EICAR self-test, heartbeats, downloads the file, repeats the signature
   check, rejects PDFs with JavaScript/launch actions/embedded files/rich media/XFA or encryption, runs ClamAV,
   then either copies the file to `student-documents/‹student›/‹file›` and records *clean*, or deletes it and
   records *rejected* — which restores the previous version and its feedback and tells the student.
6. Only clean files can be previewed or downloaded: `document_hub_open_file` authorises and logs, then the server
   creates a 120-second signed link with the user's own session, and Storage checks its SELECT policy again.

## 5. User interface

Student (`/studio/documents`, shown when `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=on`):

- Sidebar **Documents** after Applications; "Documents & Payments" is shown as "Payments" (same `/payments`
  link) so two items never both say "Documents". Studio stays unhighlighted on the Hub.
- Studio hub: **Complete your documents** prompt with the ring and "N of M required documents submitted"
  (database numbers), Upload Documents and View Checklist. Shown once the profile is started and the checklist
  has first-review lines.
- **Your Document Hub**: summary ring, checklist dialog, two tabs (Your Documents / Shared by Nextwise),
  category sections, cards with status badge, stage tag, file details, counsellor feedback, upload progress with
  retry/cancel, "security check running" note, version history with downloads of earlier clean versions.
- Upload dialog: drag-and-drop + Browse Files (desktop), Files / Photo Library / Camera (phones), the three file
  checks, variant choice for test certificates, privacy notes.
- Preview dialog: image or PDF from the Storage origin, metadata panel, Download, Close; full-screen on phones
  with "Open the full document" and Download.
- Shared by Nextwise: filters, offer-letter styling, issuer and "Shared by: Nextwise", programme, offer type,
  date, Preview Letter / Download PDF / View Related Application (`/applications/‹id›`).
- Bell: unread badge and list from `student_notifications`; links are Document Hub routes only.
- When uploads are closed: a status line explains it, upload buttons are disabled, existing files stay
  viewable. No simulated success anywhere.

Staff (Counsellor Studio case page and Admin student page, shown when the switch is `staff` or `on` and the
role has `student-documents:read`; the database still decides per student):

- progress, waiting-for-review count, upload state;
- checklist with preview, Mark under review, Accept for counselling, Request replacement (reason dialog),
  version and review history;
- change the checklist (require / waive, per stage, optionally per application);
- Upload for student → draft (type, application, issuer, title, programme, note, file) → Preview & publish with
  an explicit "this is for ‹student›" confirmation → published; admins can withdraw with a reason.

## 6. Design lock

The components are the approved prototype's, using the site's existing tokens (`Card`, `Button`, colours,
radius, fonts, brand icon). Differences from the recording, all caused by real data or security:

| Prototype | Production | Why |
|---|---|---|
| "Demo" marks, demo university initials "DU" | removed; initials from the real issuer name | real data |
| "Counsellor: Meera" in the summary | not shown | a student cannot read the counsellor directory (RLS) |
| WebP accepted | PDF, JPEG, PNG only | spec §15 and bucket configuration |
| preview of a page image | the actual file through a 120 s signed link | real files |
| upload instantly previewable | "security check running" until the scanner passes it | spec §15 |
| demo data stages "University only" | the database stages (first review, applications, later, optional) | database-backed checklist |

Side-by-side comparison with eight frames of the approved video: see the desktop visual regression report.

## 7. Privacy notes (spec §25)

Collection is purpose-specific (checklist rules ask only for what each stage needs; passport only for
applications abroad), the upload dialog states who can open files and why, storage is private, staff access is
limited to admins and the active assigned counsellor and every open is logged. Retention periods, deletion and
export procedures, DPDP Act 2023 and GDPR obligations and cross-border transfer (the Supabase region) need a
human decision — see the access-security report §7. No compliance certification is claimed.

## 8. Tests

See `NEXTWISE-AUTOMATED-TEST-REPORT.md`. In short: 174/174 database security and workflow checks on a disposable
PostgreSQL built from 0001–0022; 78/78 browser checks on a production build; 21/21 unit tests; no new failures in
the existing suites.

## 9. Blockers to production activation

1. **Push**: this session cannot push to GitHub (GitHub account not linked here), so no Vercel Preview could be
   built. The installer pushes the branch from your machine.
2. **Supabase**: no access to QA or production projects from this session. Migration 0027 has only been applied
   to local disposable databases. QA must be run first (QA setup instructions).
3. **Malware scanner**: no scanner is operating. The worker is ready (`scripts/document-hub/scanner.ts`) but
   needs a host with ClamAV and the service-role key. Until it runs, uploads stay closed by design.
4. **Real Storage API**: storage policies were tested as SQL against `storage.objects` under each role, which is
   what the Storage API does, but not through the Storage server itself. Setting up a local Storage API in this
   session was refused by a safety check and was not retried. The QA checklist includes these tests against
   the real API.
