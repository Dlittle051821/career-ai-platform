# Platform Enhancement V1.0 — QA Setup Instructions

QA must be a **separate Supabase project** with no production student data. Never copy production data into QA.
Never use real student documents as test files — use the generated samples in §4.

## 1. Identify the projects (do not go by display names)

1. Vercel → project `nextwise-world-sta` → Settings → Environment Variables. Note the value *host* of
   `NEXT_PUBLIC_SUPABASE_URL` for **Production** and for **Preview** (do not decrypt secrets you don't need).
   The project ref is the subdomain (`https://‹ref›.supabase.co`).
2. The production ref is the one mapped to the Production environment. (The v562 release scripts in
   `supabase/release/` name `bwlkxunujngksibfzzfv`; confirm it matches the Vercel mapping before relying on it.)
3. QA = a different ref, owned by Nextwise, with only test accounts. If Preview currently points at production,
   create a QA project first and point Preview at it — do not test Document Hub uploads against production.

## 2. Prepare QA

```bash
# from the release worktree
supabase link --project-ref <QA_REF>
supabase db push          # brings QA to 0001–0022 if it is behind (shows the plan first)
```

Then, in the QA SQL editor (or `psql "$QA_DB_URL"`):

1. Run `supabase/migrations-proposed/document-hub-v1/0027_document_hub_v1.sql` (one transaction; it aborts on any
   failed postcondition).
2. Run it a second time — it must succeed again (idempotency).
3. Check:
   ```sql
   select id, public from storage.buckets where id in ('document-quarantine','student-documents');  -- both false
   select uploads_enabled, scanner_heartbeat_at from document_hub_settings;                         -- false, null
   select count(*) from document_types;                                                             -- 32
   select tgname from pg_trigger where tgname = 'admin_student_meta_guard_cc25';                    -- 1 row
   ```

## 3. Scanner on QA

On any small Linux host (not Vercel):

```bash
sudo apt-get install -y clamav-daemon clamav-freshclam && sudo systemctl enable --now clamav-freshclam clamav-daemon
git clone … && npm ci
export SUPABASE_URL=https://<QA_REF>.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=<QA service role key>     # QA key only; store as a secret, never in the repo
export DOCUMENT_SCANNER_COMMAND="clamdscan --no-summary --stdout --fdpass -"
npx tsx scripts/document-hub/scanner.ts --self-test          # must print "self-test passed"
npx tsx scripts/document-hub/scanner.ts                      # leave running (systemd unit recommended)
```

Then, as a QA admin in the SQL editor: `select document_hub_admin_set_uploads(true);` is callable only with an
admin JWT; from the SQL editor use `update document_hub_settings set uploads_enabled = true;`.
`select document_hub_uploads_open();` must be true while the scanner runs and false ~10 minutes after it stops.

## 4. QA accounts and data

Create through the app's normal sign-up (QA project): Student A, Student B, Counsellor C, Counsellor D, Admin X,
Finance F. In SQL: give C/D the `counsellor` role and active `counsellors` rows, X `admin`, F `finance`; assign A
to C in `admin_student_meta`. Give A a profile (current status undergraduate, Class 10/12 completed, Bachelor's
ongoing, study abroad yes, destination Germany) and one application (preparing) to a test university in Germany
with a postgraduate course.

Test files: generate locally — never real documents:

```bash
printf '%%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%%%EOF\n' > test-transcript.pdf
printf 'not a pdf' > renamed.pdf
printf 'X5O!P%%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' > eicar.pdf
printf '%%PDF-1.4\n<</S/JavaScript/JS(app.alert(1))>>\n%%%%EOF\n' > active.pdf
head -c 27000000 /dev/zero > big.pdf
```

## 5. QA checklist (must all pass before production)

Automated, against a disposable local database (any machine with PostgreSQL 16):
`NW_SECURITY_PG_ADMIN_URL=postgres://postgres@localhost:5432/postgres NW_SECURITY_PG_DISPOSABLE=1 node --test scripts/security/document-hub.db.test.mjs` → 174 passed.

Manual / API on QA (Preview deployment with `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=on` and the QA Supabase vars):

| # | Test | Expected |
|---|---|---|
| 1 | A opens /studio/documents | checklist as in the implementation report §3; "Uploads paused" note if the scanner is off |
| 2 | A uploads `test-transcript.pdf` to Bachelor's transcripts | progress bar, then "security check running", then Preview/Download within ~1 min |
| 3 | A uploads `renamed.pdf` | refused in the dialog ("contents don't match a PDF") |
| 4 | A uploads `big.pdf` | refused (size) |
| 5 | Upload `eicar.pdf` via the API path (bypass the browser check) | scanner rejects, file never openable, A notified |
| 6 | Upload `active.pdf` | rejected by the scanner (PDF contains JavaScript) |
| 7 | Copy a signed preview link, wait 3 minutes, open it | Storage refuses (expired) |
| 8 | As B, call `document_hub_open_file` with A's file id (REST `rpc/…` with B's token) | "Document not found." |
| 9 | As B, `GET /storage/v1/object/sign/student-documents/‹A›/‹file›` | refused |
| 10 | Anonymous `GET /storage/v1/object/public/student-documents/…` | 400/404 (bucket private) |
| 11 | As A, `POST /storage/v1/object/document-quarantine/‹random path›` | refused by RLS |
| 12 | As A, re-POST to an already-uploaded reserved path with `x-upsert: true` | refused (no UPDATE policy) |
| 13 | C reviews: under review → request replacement (reason) | A sees feedback on the card + bell notification |
| 14 | A uploads a new version | Submitted; history shows v1 "Replaced after feedback" |
| 15 | D (unassigned) opens A's page in Counsellor Studio | no Document Hub panel; RPC refused |
| 16 | C: Upload for student → conditional offer, application, issuer = university | draft; A sees nothing |
| 17 | C publishes with the confirmation | A: one notification "An admission document is now available…", card with university/programme/issuer |
| 18 | C publishes again (double-click / retry) | no duplicate, no second notification |
| 19 | Application stage/decision before and after 17 | unchanged |
| 20 | X withdraws the letter | disappears for A; history kept |
| 21 | Stop the scanner 11 minutes | uploads close for A and C |
| 22 | F (finance) opens A's admin page | no Document Hub panel |
| 23 | Mobile 375 px: upload from Files/Photo Library/Camera; preview opens full screen; page scrolls normally | pass |
| 24 | Existing: /pricing, /studio/career, Career Intelligence, application documents upload | unchanged |
