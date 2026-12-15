# Platform Enhancement V1.0 — Rollback and Recovery Plan

## Application (both changesets)

The previous production deployment `dpl_31CFJVuZK5aFSpzU64tsCPdsAhnq` (commit `8e6d896`) stays in Vercel.
Rollback: Vercel → Deployments → that deployment → *Promote to Production* (or *Instant Rollback*). Both domains
follow. No database step is needed: the code at `8e6d896` does not reference any 0027 object.

Changeset A alone: revert commit "Desktop homepage: remove per-frame whole-page style work from the opening"
(`git revert`, no force-push) and redeploy. It touches only the homepage engine files listed in the performance
report.

## Document Hub without a code rollback

| Problem | Action | Effect |
|---|---|---|
| Hide the Hub | unset `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB` (or `staff`) and redeploy | students see no Documents page; data kept |
| Stop new uploads | `update document_hub_settings set uploads_enabled = false;` | reservations refused immediately |
| Scanner misbehaving | stop it | uploads close within 10 minutes; pending files wait; nothing becomes openable |
| A shared document went to the wrong student | admin: Withdraw (reason) | hidden from the student at once; record and audit kept |
| Suspected exposure | set `uploads_enabled = false` and hide the Hub; issued links expire within 120 s on their own; review `document_events` (`file_opened`) | every open is in the audit trail |

## Database

0027 is additive. Leaving it in place after an application rollback is safe (unused tables, private buckets).

`supabase/migrations-proposed/document-hub-v1/0027_document_hub_v1_ROLLBACK.sql` removes it, except the CC-25
caseload guard, which closes a security hole and stays. It **refuses** to run while any Document Hub record or
stored file exists. To remove data deliberately (e.g. QA): export what must be kept, delete the files from both
buckets through the Storage API/dashboard, then in the same SQL session
`select set_config('nextwise.document_hub_rollback','DELETE-DOCUMENT-HUB-DATA', false);` and run the script.
Tested: refusal with data present; full removal and clean re-apply on an empty install.

Point-in-time recovery restores the whole database and would lose every other change since the restore point —
use only for a disaster, with the backup time noted in deployment phase 6.

## Recovery of student files

Files are never deleted on replacement; every version stays in `student-documents` with its `document_files` row.
To recover a version a student replaced, staff can open it from the version history. Rejected files are deleted
by design (they failed the malware check).
