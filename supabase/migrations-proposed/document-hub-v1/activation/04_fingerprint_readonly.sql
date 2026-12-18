-- Document Hub V1.0 — schema fingerprint (read-only). Same result on two databases = same 0027 objects
-- (functions, privileges, columns, constraints, indexes, triggers, policies, buckets, comments, catalogue rows).
with t(n) as (values ('document_hub_settings'),('document_types'),('document_requirement_rules'),('student_document_requirements'),
  ('student_documents'),('shared_documents'),('document_files'),('document_reviews'),('document_upload_intents'),('document_events'),('student_notifications')),
parts as (
  select 'functions' k, md5(string_agg(p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'||p.prosrc||coalesce(array_to_string(p.proconfig,','),'')||p.prosecdef::text||p.provolatile::text
         ||has_function_privilege('anon',p.oid,'execute')::text||has_function_privilege('authenticated',p.oid,'execute')::text||has_function_privilege('service_role',p.oid,'execute')::text
         ||coalesce(obj_description(p.oid,'pg_proc'),''), '|' order by p.proname, pg_get_function_identity_arguments(p.oid))) v, count(*) n
  from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and (p.proname like 'document\_hub\_%' or p.proname='admin_student_meta_guard_cc25')
  union all select 'columns', md5(string_agg(c.table_name||'.'||c.column_name||':'||c.data_type||':'||coalesce(c.column_default,'')||c.is_nullable::text, '|' order by c.table_name, c.ordinal_position)), count(*)
  from information_schema.columns c join t on t.n=c.table_name where c.table_schema='public'
  union all select 'constraints', md5(string_agg(r.relname||'.'||k.conname||':'||pg_get_constraintdef(k.oid), '|' order by r.relname, k.conname)), count(*)
  from pg_constraint k join pg_class r on r.oid=k.conrelid join t on t.n=r.relname join pg_namespace s on s.oid=r.relnamespace where s.nspname='public'
  union all select 'indexes', md5(string_agg(indexdef, '|' order by indexname)), count(*) from pg_indexes i join t on t.n=i.tablename where i.schemaname='public'
  union all select 'triggers', md5(string_agg(r.relname||'.'||g.tgname||':'||pg_get_triggerdef(g.oid), '|' order by r.relname, g.tgname)), count(*)
  from pg_trigger g join pg_class r on r.oid=g.tgrelid where not g.tgisinternal and (r.relname in (select n from t) or g.tgname='admin_student_meta_guard_cc25')
  union all select 'table_comments_rls', md5(string_agg(r.relname||coalesce(obj_description(r.oid,'pg_class'),'')||r.relrowsecurity::text, '|' order by r.relname)), count(*)
  from pg_class r join t on t.n=r.relname join pg_namespace s on s.oid=r.relnamespace where s.nspname='public'
  union all select 'storage_policies', md5(string_agg(policyname::text||cmd||array_to_string(roles,',')||coalesce(qual,'')||coalesce(with_check,''), '|' order by policyname)), count(*)
  from pg_policies where schemaname='storage' and policyname like 'Document Hub:%'
  union all select 'buckets', md5(string_agg(id||public::text||file_size_limit::text||array_to_string(allowed_mime_types,','), '|' order by id)), count(*)
  from storage.buckets where id in ('document-quarantine','student-documents')
  union all select 'catalogue_types', md5(string_agg(row(d.*)::text, '|' order by d.key)), count(*) from public.document_types d
  union all select 'catalogue_rules', md5(string_agg(row(d.*)::text, '|' order by d.rule_key)), count(*) from public.document_requirement_rules d
)
select k, n, v from parts order by k;
