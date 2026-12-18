-- Document Hub V1.0 activation — PREFLIGHT (read-only). Run in the SQL editor of the target project BEFORE 0027.
-- It changes nothing. Every row must show ok = true, except the rows marked "info". Stop if any check is false.
with
  mig as (select case when to_regclass('supabase_migrations.schema_migrations') is null then 'no supabase_migrations.schema_migrations table'
                 else (xpath('/row/v/text()', query_to_xml('select string_agg(version, '','' order by version) v from supabase_migrations.schema_migrations', false, false, '')))[1]::text end v),
  coll as (select string_agg(c.relname, ',') names from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relname in ('document_hub_settings','document_types','document_requirement_rules',
           'student_document_requirements','student_documents','document_files','document_reviews','shared_documents',
           'document_upload_intents','document_events','student_notifications')),
  fncoll as (select count(*) n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname like 'document\_hub\_%'),
  bkt as (select string_agg(id, ',') ids from storage.buckets where id in ('document-quarantine','student-documents'))
select 'project ref (compare with Vercel mapping)' as check, current_database() || ' @ ' || coalesce(current_setting('cluster_name', true), '?') as value, null::boolean as ok, 'info' as kind
union all select 'migration versions recorded', (select v from mig), null, 'info'
union all select 'no Document Hub table exists yet', coalesce((select names from coll), 'none'), (select names from coll) is null, 'check'
union all select 'no document_hub_* function exists yet', (select n from fncoll)::text, (select n from fncoll) = 0, 'check'
union all select 'no Document Hub bucket exists yet', coalesce((select ids from bkt), 'none'), (select ids from bkt) is null, 'check'
union all select 'required 0001-0022 objects present', 'admin_roles, counsellors, admin_student_meta, applications, universities, courses, student_profiles, student_education, student_study_preferences, set_updated_at(), is_admin_role()',
  (select count(*) = 9 from pg_tables where schemaname = 'public' and tablename in ('admin_roles','counsellors','admin_student_meta','applications','universities','courses','student_profiles','student_education','student_study_preferences'))
  and to_regprocedure('public.set_updated_at()') is not null and to_regprocedure('public.is_admin_role(text[])') is not null, 'check'
union all select 'applications.stage allows the 0017 stages', (select pg_get_constraintdef(oid) from pg_constraint where conname = 'applications_stage_check'),
  (select pg_get_constraintdef(oid) like '%ready_to_submit%' from pg_constraint where conname = 'applications_stage_check'), 'check'
union all select 'CC-25 caseload guard already present (0027 re-creates the identical body either way)',
  (select count(*)::text from pg_trigger where tgname = 'admin_student_meta_guard_cc25'), null, 'info'
union all select 'existing guard body is the CC-25 body (if present)',
  coalesce((select md5(prosrc) from pg_proc where proname = 'admin_student_meta_guard_cc25'), 'absent'),
  coalesce((select prosrc like '%new.student_user_id is distinct from old.student_user_id%' from pg_proc where proname = 'admin_student_meta_guard_cc25'), true), 'check'
union all select 'other UPDATE triggers on admin_student_meta (must not conflict)',
  coalesce((select string_agg(tgname, ',') from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname = 'admin_student_meta' and not tgisinternal and tgname <> 'admin_student_meta_guard_cc25'), 'none'), null, 'info'
union all select 'NW07 case-access helper present (open question A7)', (to_regprocedure('public.counsellor_has_case_access(uuid)') is not null)::text, null, 'info'
union all select 'counsellors.is_active column present', (select count(*)::text from information_schema.columns where table_schema='public' and table_name='counsellors' and column_name='is_active'),
  exists (select 1 from information_schema.columns where table_schema='public' and table_name='counsellors' and column_name='is_active'), 'check'
union all select 'storage schema present', (select count(*)::text from pg_tables where schemaname='storage' and tablename in ('buckets','objects')),
  (select count(*) = 2 from pg_tables where schemaname='storage' and tablename in ('buckets','objects')), 'check'
union all select 'existing application-documents bucket untouched by 0027', coalesce((select id || ' public=' || public from storage.buckets where id = 'application-documents'), 'absent'), null, 'info'
union all select 'counts (unchanged by 0027): students / caseload rows / applications',
  (select count(*) from profiles)::text || ' / ' || (select count(*) from admin_student_meta)::text || ' / ' || (select count(*) from applications)::text, null, 'info';
