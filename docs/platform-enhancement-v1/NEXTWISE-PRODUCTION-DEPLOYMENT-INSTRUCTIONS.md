# Platform Enhancement V1.0 — Production Deployment Instructions

Two changesets, released separately so each can be verified and rolled back on its own:

- **A — Desktop homepage performance**: application code only. No database change. Can ship first.
- **B — Document Hub V1.0**: migration 0027, private buckets, scanner, then the application with the switch.

Nothing here is automatic. The installer never runs a migration and never deploys.

## Phase 1–2 — Code and engineering validation (done in the package)

See the automated test and build reports. Re-run locally after installing:
`npm ci && npx tsc --noEmit && npm run lint && npx vitest run && npm run build`.

## Phase 3 — QA backend

Follow `NEXTWISE-QA-SETUP-INSTRUCTIONS.md` completely, including the scanner and the 24-step checklist.

## Phase 4 — Vercel Preview

1. Push: run the installer with `-Push` (or `git push -u origin feature/nextwise-platform-enhancement-v1`).
2. Vercel builds a Preview for the branch. Confirm the Preview's commit equals the release SHA in `RELEASE-SHA.txt`.
3. Preview environment variables: QA Supabase URL/key, and `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=on` **for Preview
   only**. Never put the service-role key in Vercel for this feature — the web app does not use it.
4. Smoke: homepage desktop 1440×900 (opening starts promptly, no layout jump), phone 390 px (native scrolling,
   N animation), /pricing, /studio, /studio/career, sign-in, then QA checklist items 1–24 against the Preview.

## Phase 5 — Security gate (stop if any item fails)

- [ ] 174/174 database checks pass (local) and QA items 7–12, 15, 18, 22 pass on the real Storage API
- [ ] both buckets private (`select id, public from storage.buckets`)
- [ ] scanner self-test passes on the production scanner host; heartbeat visible
- [ ] EICAR upload rejected end-to-end on QA
- [ ] no service-role key in any `NEXT_PUBLIC_` variable or browser bundle (`grep -r service_role .next/static` empty)
- [ ] privacy owner has approved the upload notice text and retention decision (access-security report §7)

## Phase 6 — Production database

1. **Backup**: Supabase dashboard → Database → Backups: confirm a fresh daily backup (or PITR) exists; note
   its time. Additionally export the schema: `supabase db dump --linked --schema public,storage -f pre-0027-schema.sql`.
2. **Pre-flight (read-only)** on production:
   ```sql
   select max(version) from supabase_migrations.schema_migrations;               -- expect the 0022 era
   select to_regclass('public.student_documents');                                -- must be NULL (not applied yet)
   select tgname from pg_trigger where tgname = 'admin_student_meta_guard_cc25';  -- 0 or 1 row; both are fine
   select count(*) from storage.buckets where id in ('document-quarantine','student-documents'); -- 0
   ```
3. Apply `0027_document_hub_v1.sql` once in the SQL editor (single transaction; postconditions abort on failure).
   Record it: `insert into supabase_migrations.schema_migrations(version, name) values ('0027','document_hub_v1') on conflict do nothing;`
   (only if the project tracks migrations there — check the pre-flight result).
4. Verify: same queries as QA §2.3; `uploads_enabled` is **false**.

## Phase 7 — Production application

Order matters:

1. Deploy Changeset A and B code with the switch **off** (`NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB` unset). Nothing
   about the Hub is visible; the homepage fix is live. Promote the exact release commit in the existing Vercel
   project; do not change domains.
2. Verify Phase 8 items for the homepage on both domains.
3. Start the production scanner (production service-role key on the scanner host only). Confirm heartbeat.
4. Set `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=staff` and redeploy: staff panels only. Staff rehearse on a test
   student account: upload for student, publish, review.
5. Enable uploads: `update document_hub_settings set uploads_enabled = true;` (or as an admin through
   `document_hub_admin_set_uploads(true)`).
6. Set `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=on` and redeploy: students see Documents.

## Phase 8 — Production verification (claim LIVE only after all pass)

- [ ] `https://www.nextwise.world` and `https://nextwise.world` both serve the release deployment (Vercel
      deployment → Domains; `curl -sI` both)
- [ ] desktop opening starts promptly, no layout shift; phone scrolling native
- [ ] Studio loads; Documents in the sidebar; checklist correct for a test student
- [ ] test student: upload → scan → preview → download; replacement after counsellor feedback
- [ ] counsellor: review; upload offer letter for the test student; publish; one notification
- [ ] another test student and an unassigned counsellor cannot open it (QA items 8, 9, 15)
- [ ] /pricing and Career Intelligence unchanged; no new runtime errors (Vercel → Runtime errors, 24 h)

## Notes

- The release switch only controls visibility. Turning it off hides the Hub instantly (redeploy) without touching
  data.
- Turning uploads off: `update document_hub_settings set uploads_enabled = false;` (or stop the scanner — uploads
  close within 10 minutes).
