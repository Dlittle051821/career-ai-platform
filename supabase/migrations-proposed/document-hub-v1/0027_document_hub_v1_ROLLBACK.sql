-- ============================================================================
-- 0027 ROLLBACK — Nextwise Document Hub V1.0
-- ============================================================================
-- Removes everything 0027 created EXCEPT the CC-25 caseload guard trigger
-- (admin_student_meta_guard_cc25), which closes a security hole and must stay.
--
-- SAFETY: refuses to run while any Document Hub record or stored file exists,
-- because rolling back would destroy student documents and their audit trail.
-- To remove data deliberately (e.g. a QA environment), first export what must
-- be kept, then in the same session run:
--   select set_config('nextwise.document_hub_rollback', 'DELETE-DOCUMENT-HUB-DATA', false);
-- Storage objects are NOT deleted by SQL here: remove them through the Storage
-- API (or the dashboard) before running this script, otherwise it refuses.
-- Application rollback alone (Vercel) never needs this script: with the
-- feature flag off the new tables are simply unused.
-- ============================================================================
begin;

do $guard$
declare
  v_rows bigint := 0;
  v_objects bigint := 0;
begin
  if to_regclass('public.student_documents') is not null then
    select (select count(*) from public.student_documents) + (select count(*) from public.shared_documents)
         + (select count(*) from public.document_files) + (select count(*) from public.student_notifications)
         + (select count(*) from public.document_events)
      into v_rows;
  end if;
  select count(*) into v_objects from storage.objects where bucket_id in ('document-quarantine', 'student-documents');
  if v_objects > 0 then
    raise exception 'Rollback refused: % stored document file(s) still exist. Remove them through the Storage API first.', v_objects;
  end if;
  if v_rows > 0 and coalesce(current_setting('nextwise.document_hub_rollback', true), '') <> 'DELETE-DOCUMENT-HUB-DATA' then
    raise exception 'Rollback refused: % Document Hub record(s) exist. See the header of this file.', v_rows;
  end if;
end
$guard$;

drop policy if exists "Document Hub: upload into own reserved quarantine path" on storage.objects;
drop policy if exists "Document Hub: read clean documents the caller may open" on storage.objects;
delete from storage.buckets where id in ('document-quarantine', 'student-documents');

drop table if exists public.student_notifications cascade;
drop table if exists public.document_events cascade;
drop table if exists public.document_upload_intents cascade;
drop table if exists public.document_reviews cascade;
drop table if exists public.document_files cascade;
drop table if exists public.shared_documents cascade;
drop table if exists public.student_documents cascade;
drop table if exists public.student_document_requirements cascade;
drop table if exists public.document_requirement_rules cascade;
drop table if exists public.document_types cascade;
drop table if exists public.document_hub_settings cascade;

do $drop$
declare
  r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'document\_hub\_%'
  loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end
$drop$;

notify pgrst, 'reload schema';
commit;
