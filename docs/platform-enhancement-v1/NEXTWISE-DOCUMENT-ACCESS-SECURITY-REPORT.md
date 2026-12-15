# Document Hub V1.0 — Document Access Security Report

Scope: who can read, change, publish and open Document Hub records and files. Evidence:
`scripts/security/document-hub.db.test.mjs` (174 checks, all passing; full output in
`evidence/document-hub-db-security.txt`), run on a disposable local PostgreSQL 16 built from the real
`supabase/migrations/0001–0022` plus a Supabase-like shim (roles `anon` / `authenticated` / `service_role`,
`auth.uid()` from the JWT claims, `storage.buckets` / `storage.objects` with RLS).

What these tests are and are not: every call is made as the real database role with a JWT `sub`, exactly as
PostgREST and the Storage API make them, so RLS, grants and function checks are exercised for real. The Storage
API server and PostgREST themselves were not part of the run (see §6).

## 1. Model

| Who | Can |
|---|---|
| Anonymous | nothing (no table or function access) |
| Student | read their own Hub; reserve and finalise uploads for checklist items on their own account; open their own clean files and their own **published** shared documents; mark their own notifications read |
| Assigned counsellor (active `counsellors` row, assigned on `admin_student_meta`) | everything a counsellor needs for **that** student: view, preview, review, request replacement, change the checklist, draft and publish shared documents |
| super_admin / admin | the same for any student, plus enable uploads and withdraw shared documents |
| finance / analyst / content_editor | nothing (no permission in `permissions.ts`, and the database refuses) |
| Unassigned or inactive counsellor | nothing for that student |
| Discovery-session assignment | grants nothing in the Hub |
| Scanner (service role, outside the web app) | heartbeat and scan results only |

Roles come from `admin_roles` via the existing `is_admin_role()` — never from user metadata. Staff functions
accept a student id but check `document_hub_staff_can_access(student)` first; student functions accept no
student id at all (identity is `auth.uid()`). Missing and forbidden records give the same answer
("Document not found.") so ids cannot be probed.

## 2. Results by area

| Area | Checks | Result |
|---|---:|---|
| Caseload hijack (reproduced on 0001–0022, closed by 0027) | 4 | pass |
| Grants: no direct table access, anon blocked, scanner functions service-role only, buckets private | 13 | pass |
| Checklist from database rules; staff can add/waive only for their students | 15 | pass |
| Upload gate (disabled by default, needs admin + live scanner) | 7 | pass |
| Upload validation in the database | 15 | pass |
| Storage isolation for uploads | 9 | pass |
| File access isolation (RPC and storage SELECT policy, 7 actor types) | 31 | pass |
| Review state machine, replacement, version history | 27 | pass |
| Expired reservations | 3 | pass |
| Shared documents: draft, deliberate publish, notification, isolation, withdrawal | 31 | pass |
| Audit trail | 14 | pass |
| Rollback safety | 5 | pass |
| **Total** | **174** | **174 pass, 0 fail** |

## 3. The release blockers named in the brief

| Brief §30 / §36 Phase 5 condition | Evidence |
|---|---|
| Student documents publicly accessible | both buckets `public = false` (migration postcondition + test); anon sees no objects and cannot call any Hub function |
| Cross-student access | another student cannot open a file (RPC), sign a link for it (storage SELECT), finalise another's upload, list another's shared documents, mark another's notifications |
| Unassigned counsellor access | refused for Hub load, file open, link signing, review, checklist change, share, publish |
| Inactive counsellor | refused; access disappears as soon as `counsellors.is_active` is false |
| Staff roles spoofed | roles only from `admin_roles`; a student passing another student's id to staff functions is refused; finance refused |
| Upload validation bypass | the database repeats every check; the storage policy accepts only the reserved path; finalise compares stored size/type |
| Malware controls incomplete | nothing opens until the scanner marks it clean; uploads closed without a live, self-tested scanner (see upload report) |
| Private links exposed | links are created per request, expire in 120 s, need the caller's own session; notifications are constrained to Document Hub routes |
| Expired links / reservations | expired reservations refused for upload and finalise; a signed link is created only after a fresh authorisation |
| Duplicate publish | publishing twice is a no-op; one notification (unique dedupe key); retrying a share returns the same draft |
| Invalid status transitions | every disallowed move refused; stale file id refused (`40001`) |
| Admission status changed by an upload | application `stage`, `decision_status`, `offer_type` identical before and after publishing an offer letter |

## 4. Finding fixed in this release: caseload hijack

On 0001–0022 the counsellor UPDATE policy on `admin_student_meta` lets a counsellor change
`student_user_id` on their own caseload row — repointing it at any student and gaining access to that student's
data (reproduced: the update succeeds). 0027 adds the guard trigger from the proposed CC-25 migration
(byte-identical, so applying both is harmless): `student_user_id` is immutable for everyone. Whether CC-25 is
already applied in production is not known from here — the pre-flight query in the deployment instructions
checks it.

## 5. Audit

`document_events` records upload started/finalised, scan clean/rejected, reviews, requirement changes, drafts,
publication, withdrawal and **every file open**, with the actor's role. It stores ids only — no file names — and
cannot be edited or deleted, even by the table owner (deletion only via account-deletion cascades).

## 6. Not covered here (must run in QA)

- The Supabase Storage API and PostgREST themselves (signed URL expiry enforced by Storage, `x-upsert: false`
  conflict answer, bucket MIME/size limits, CORS). A local Storage/PostgREST setup was refused by a safety check
  in this session and was not attempted another way.
- Real JWTs from Supabase Auth.

The QA checklist (`NEXTWISE-QA-SETUP-INSTRUCTIONS.md` §5) lists these as curl/browser tests with expected answers.

## 7. Decisions that need a human

- **Retention**: how long to keep superseded and rejected versions, and documents of students who leave.
  Nothing is deleted automatically today.
- **Deletion and export requests**: there is no self-service export or delete yet (roadmap P0-DH-05).
- **Legal basis and notices**: DPDP Act 2023 (India) consent/notice wording and, for EU-resident students or EU
  universities, GDPR — the upload notice text should be reviewed by whoever owns privacy.
- **Cross-border storage**: files live in the Supabase project's region; confirm that region is acceptable.
- **Staff access policy**: whether admins should see every student's documents or only on a need basis.

No certification or legal compliance is claimed by this report.
