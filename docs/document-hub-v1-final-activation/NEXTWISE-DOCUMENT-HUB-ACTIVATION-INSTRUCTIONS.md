# Document Hub V1.0 — Production Activation Instructions

Order is mandatory. Do not start a stage until the previous one is ticked. QA (`ynwzijulzksmrcwdhudv`) has already
completed stage 1 and the database part of stages 2–3 (18 Dec 2026).

Production = Supabase `bwlkxunujngksibfzzfv` (display name "Nextwise Staging" — ignore the name), Vercel project
`nextwise-world-sta`, domains `www.nextwise.world` / `nextwise.world`. Re-check the mapping before stage 2:
Vercel → Settings → Environment Variables → `NEXT_PUBLIC_SUPABASE_URL` (Production) must contain
`bwlkxunujngksibfzzfv`.

## Stage 1 — QA database ✅ done 18 Dec 2026
Preflight 8/8, 0027 applied, postconditions 13/13, fingerprint identical to the verified file.

## Stage 2 — Scanner host (needs your cost approval)
1. Choose a hosting option in `scripts/document-hub/deploy/README.md` §2 and create the VM (EU region).
2. Install with `install-scanner-host.sh … qa`; put the **QA** URL and **QA** service-role key in
   `/etc/nextwise/document-scanner-qa.env` (Supabase → QA project → Settings → API keys). Start the worker and timer.
3. `journalctl -u nextwise-document-scanner@qa` shows `cycle: healthy=true`; QA settings row shows a fresh heartbeat
   with engine `ClamAV …` (replacing the `MANUAL-QA-NO-SCANNER` label left by the test).
4. Set `ALERT_WEBHOOK_URL`, stop the worker for 11 minutes, confirm the alert arrives, start it again.

## Stage 3 — Full QA run
1. QA admin enables uploads: as `qa-dh-admin-x`, call `document_hub_admin_set_uploads(true)` (or SQL on QA only:
   `update document_hub_settings set uploads_enabled = true where id;`).
2. `node scripts/document-hub/qa/verify-real-endpoints.mjs --out qa-full.json` with `QA_SUPABASE_URL`,
   `QA_SUPABASE_ANON_KEY` (publishable key) and `QA_PASSWORD` — **49/49 must pass**.
3. Staff workflow in the browser on a Preview deployment of the release branch with
   `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=staff` set **for that preview branch only**: counsellor upload/share/publish,
   admin withdraw. Then `on` for the same preview branch: run the 24-step checklist in the UI, including 375 px.
4. Record results in `NEXTWISE-DOCUMENT-HUB-QA-RESULTS.md`.

## Stage 4 — Production database (only after stages 2–3 pass)
1. **Backup — must be confirmed, never assumed.** Supabase Dashboard → production project → Database → Backups:
   note the latest backup time (or enable PITR), **and** take a logical schema+data dump you can restore:
   `supabase db dump --db-url "$PROD_DB_URL" -f prod-before-0027.sql` and
   `supabase db dump --db-url "$PROD_DB_URL" --data-only -f prod-data-before-0027.sql`.
   Store both outside the repository (they contain personal data). Record time, size and SHA-256 below.
2. Run `activation/01_preflight_readonly.sql` in the production SQL editor. Every `check` row must be `true`.
   Expected on 18 Dec 2026: 8/8 true, row counts `5 / 5 / 2 / 1`. **If any check is false: stop.**
3. Apply `0027_document_hub_v1.sql` (SHA-256 `74448eb1eb283bd4046c8547568d420fe4f0a5024d2a9baf5ff8fd369adcf425`)
   once, as one transaction, in the SQL editor (or `psql -v ON_ERROR_STOP=1 -f`). It is additive: creates 11 new
   tables, functions, 2 private buckets, 2 storage policies and the CC-25 guard; changes no existing row.
   Never run it from the Windows installer.
4. Run `activation/02_postconditions_readonly.sql` — every row `true`.
5. Run `activation/04_fingerprint_readonly.sql` — must equal the QA values exactly:

   | k | n | v |
   |---|---|---|
   | buckets | 2 | b8d0db3690bb9820c11416f415fbc6ea |
   | catalogue_rules | 24 | adcf843ed6cc2220e25baa403974e3b3 |
   | catalogue_types | 32 | ad426f12f3ef18e01f035f36f40b6690 |
   | columns | 143 | a4b0dede71dbd863b604cb809579d59a |
   | constraints | 89 | 9aea81e3adb685fdd54bcbc604954ebb |
   | functions | 32 | 4525623e7d22a334f87c45f68473d663 |
   | indexes | 27 | 0439d8ec0cc51832beaff53ae52895b3 |
   | storage_policies | 2 | d2035ef6d6ce50a4da39b4ecb0b2d2c5 |
   | table_comments_rls | 11 | e3df9f690a803e0d8d874c2fb14caaa0 |
   | triggers | 5 | 6b53a13a48da4b10e664fb2f5cfcfe16 |

6. Re-run the row counts from the preflight: they must be unchanged.
7. Record: date/time, operator, backup reference + dump SHA-256, migration SHA-256, postcondition and fingerprint
   output. Never run `activation/03_qa_synthetic_accounts.sql` on production (it refuses anyway).

## Stage 5 — Production scanner
Second worker instance `@production` (option A) or second host (option B) with the **production** URL and key in its
own env file. Confirm heartbeat on production. Uploads are still disabled; the switch is still off.

## Stage 6 — Privacy approval
`NEXTWISE-DOCUMENT-HUB-PRIVACY-DECISION-SHEET.md` complete and signed. Without it, stop here.

## Stage 7 — Switch `staff` (redeploy required)
`NEXT_PUBLIC_*` values are compiled into the bundle, so every change needs a new production build.
1. Merge/push the release branch and deploy it to production (or set the variable on the current production
   deployment's branch). Vercel → Environment Variables → add `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB` = `staff`,
   **Production** only.
2. Redeploy production (Deployments → latest → Redeploy, without build cache).
3. Verify the exact deployment: its commit SHA is the release commit; in the deployed JS the value `staff` is present;
   students see no Documents entry; staff see the panel.
4. Admin enables uploads in production (`document_hub_admin_set_uploads(true)`) — uploads open only while the
   production scanner heartbeat is fresh.
5. Staff test with a real counsellor and a test student account in production (synthetic files only).

## Stage 8 — Switch `on` (redeploy required)
Set the variable to `on`, redeploy, verify the deployment as in stage 7, then run the 38-step live acceptance test
in `NEXTWISE-DOCUMENT-HUB-V1-PRODUCTION-STATUS.md`. Only then report "LIVE — VERIFIED".

## Environment-variable inventory (no values)

| Variable | Where | Value / source | Secret |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel (prod + previews) | exists; prod → `bwlkxunujngksibfzzfv`, release preview → `ynwzijulzksmrcwdhudv` | no |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel | exists | no (public by design) |
| `NEXT_PUBLIC_APP_URL` | Vercel | exists | no |
| `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB` | Vercel | **absent (= off)**; later `staff`, then `on` | no |
| `RAZORPAY_*`, `SIGNATURE_*`, `STAMP_WEBHOOK_SECRET` | Vercel | exist — **do not touch** | yes |
| `SUPABASE_URL` | scanner host env file | per environment | no |
| `SUPABASE_SERVICE_ROLE_KEY` | scanner host env file only | per environment; never in Vercel, never `NEXT_PUBLIC_`, never in git or logs | **yes** |
| `DOCUMENT_SCANNER_COMMAND` | scanner host | `clamdscan --no-summary --stdout -` | no |
| `DOCUMENT_SCANNER_TIMEOUT_MS` / `_INTERVAL_MS` / `_STATUS_FILE` | scanner host | 120000 / 30000 / `/var/lib/nextwise-scanner/<env>/status.json` | no |
| `ALERT_WEBHOOK_URL` | scanner host | incoming webhook | yes (treat as secret) |
| `SCANNER_ALERT_HEARTBEAT_MIN` / `_PENDING_MIN` / `SCANNER_HEALTH_MAX_AGE_S` | scanner host | 10 / 15 / 180 | no |

## Recovery and rollback

| Situation | Action | Never |
|---|---|---|
| Scanner down | nothing breaks: uploads close by themselves after 10 min, pending files wait. Fix/restart the worker; files are processed on the next cycle. | mark files clean by hand |
| Malware detected | file is rejected automatically and never openable; student notified. Check the audit trail for the student; no manual action needed. | download the file to inspect it on a workstation |
| Bug in the UI | switch to `off` (or `staff`) + redeploy, or Vercel "Instant Rollback" to `dpl_CyY9ByfaSS9tMWMEE8PJSswvox9r` (`cf0bf37`). Database stays as is. | roll back the database |
| Uploads must stop now | `update document_hub_settings set uploads_enabled = false where id;` (or admin RPC) — takes effect immediately | stop the scanner instead (pending files would wait) |
| Suspected unauthorised access | uploads off, switch `staff`/`off` + redeploy, export `document_events` for the student(s), rotate the service-role key in Supabase and on the scanner host | delete or move documents or audit rows |
| Migration must be undone | only while **no document exists**: `0027_document_hub_v1_ROLLBACK.sql` refuses to run otherwise. After users have uploaded, do not roll back — fix forward. | run the rollback after uploads; delete storage objects |
| Failed migration | it is one transaction — nothing was applied. Read the error, fix the cause, re-run preflight. | partial manual fixes on production |
