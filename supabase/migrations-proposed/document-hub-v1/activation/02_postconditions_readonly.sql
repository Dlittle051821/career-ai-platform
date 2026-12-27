-- Document Hub V1.0 activation — POSTCONDITIONS (read-only). Run after 0027 (and again after any change).
-- Every row must show ok = true.
select * from (
  select 'tables: 11 present, RLS on' as "check",
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relrowsecurity
       and c.relname in ('document_hub_settings','document_types','document_requirement_rules','student_document_requirements','student_documents',
       'document_files','document_reviews','shared_documents','document_upload_intents','document_events','student_notifications')) = 11 as ok
  union all select 'no client role can read or write the tables directly',
    not exists (select 1 from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')
      and table_name in ('document_hub_settings','document_types','document_requirement_rules','student_document_requirements','student_documents',
       'document_files','document_reviews','shared_documents','document_upload_intents','document_events','student_notifications'))
  union all select 'anon can execute no document_hub_* function',
    not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'document\_hub\_%'
      and has_function_privilege('anon', p.oid, 'execute'))
  union all select 'scanner functions: service_role only',
    not has_function_privilege('authenticated','public.document_hub_scanner_complete(uuid,text,text,text,text)','execute')
    and not has_function_privilege('authenticated','public.document_hub_scanner_heartbeat(text)','execute')
    and has_function_privilege('service_role','public.document_hub_scanner_complete(uuid,text,text,text,text)','execute')
  union all select 'every SECURITY DEFINER document_hub function pins search_path = ''''',
    not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'document\_hub\_%'
      and p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') <> 'search_path=""')
  union all select 'buckets: both present and private, 25 MB, PDF/JPEG/PNG only',
    (select count(*) from storage.buckets where id in ('document-quarantine','student-documents') and not public
       and file_size_limit = 26214400 and allowed_mime_types <@ array['application/pdf','image/jpeg','image/png']) = 2
  union all select 'storage policies: only the two Document Hub policies touch the two buckets',
    (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'Document Hub:%') = 2
  union all select 'no UPDATE/DELETE storage policy mentions the document buckets',
    not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and cmd in ('UPDATE','DELETE','ALL')
      and (coalesce(qual,'') || coalesce(with_check,'')) ~ '(document-quarantine|student-documents)')
  union all select 'uploads start DISABLED', (select not uploads_enabled from document_hub_settings where id)
  union all select 'catalogue: 32 types (9 staff), 24 rules',
    (select count(*) = 32 and count(*) filter (where owner='staff') = 9 from document_types) and (select count(*) = 24 from document_requirement_rules)
  union all select 'caseload guard trigger present and enabled',
    exists (select 1 from pg_trigger where tgname='admin_student_meta_guard_cc25' and tgenabled = 'O')
  union all select 'append-only triggers present',
    (select count(*) from pg_trigger where tgname in ('document_reviews_append_only','document_events_append_only')) = 2
  union all select 'no Document Hub data yet (fresh install)',
    (select count(*) from student_documents) + (select count(*) from shared_documents) + (select count(*) from document_files) = 0
) t order by ok, "check";
