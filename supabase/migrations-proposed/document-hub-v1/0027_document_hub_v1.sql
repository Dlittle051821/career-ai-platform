-- ============================================================================
-- 0027 — Nextwise Document Hub V1.0 (Platform Enhancement V1.0, Changeset B)
-- ============================================================================
-- Additive. Written against 0001-0022 as they are in this repository (the
-- release baseline 8e6d896). Numbered 0027 because 0023-0026 are taken by the
-- proposed CC-24/CC-25/CC-26 migrations and the v562 production 0024 release
-- script; none of those files is required by, or changed by, this migration.
--
-- WHAT THIS ADDS
--   * A student-level document checklist, computed in the database from the
--     student's own profile (qualifications held, intended qualification,
--     destinations, application stage) plus staff-added requirements.
--   * Student documents with persisted review status and full version history.
--   * Staff-shared documents (offer letters, acknowledgements, reports) with a
--     separately recorded issuer, university, programme, application, uploader,
--     upload date and publication status. Publishing is a separate deliberate
--     action and never changes an application's stage or decision.
--   * In-app student notifications (deduplicated, read/unread, links are
--     Document Hub routes only — never storage URLs).
--   * Two PRIVATE storage buckets: every upload lands in `document-quarantine`;
--     only the malware scanner (service role, outside the web app) moves a file
--     to `student-documents` after it passes. Nothing is previewable or
--     downloadable until scan_status = 'clean'. Uploads are refused unless an
--     admin has enabled them AND the scanner has sent a heartbeat within the
--     last 10 minutes — so if the scanner is not running, the feature fails
--     closed instead of collecting unscanned files.
--
-- RELATION TO THE EXISTING application_documents SYSTEM (0018-0022)
--   application_documents stays exactly as it is: it holds per-application
--   files used by the submission workflow and its snapshots (0021/0022). The
--   Document Hub is the student-level collection (before and across
--   applications) plus the staff-to-student channel, which did not exist. No
--   table, policy or function from 0001-0022 is altered, except the CC-25
--   guard trigger below, which only adds a restriction.
--
-- SECURITY MODEL (same pattern as 0018)
--   * RLS is enabled on every new table and NO table is granted to anon or
--     authenticated. All access is through SECURITY DEFINER functions with
--     search_path = '' that derive identity from auth.uid() only. A
--     client-supplied student id is only ever accepted by staff functions, and
--     each of those re-checks staff access to that student first.
--   * Staff access = super_admin/admin (admin_roles), or a counsellor whose
--     counsellors row is ACTIVE and who is the assigned counsellor on the
--     student's admin_student_meta row. Discovery-session assignments grant
--     nothing here. Roles are read from admin_roles (never user metadata).
--   * Storage: INSERT only into the quarantine bucket, only at a path the
--     caller reserved through an upload intent; SELECT (needed to create a
--     signed URL) only for clean files the caller may open. No UPDATE/DELETE
--     policies: clients can neither overwrite nor delete stored files.
--
-- Idempotent: safe to run again. One transaction; postconditions at the end
-- abort the whole migration if any guarantee does not hold.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- PART 0 — CC-25 caseload guard (byte-identical to the proposed CC-25 body)
-- ----------------------------------------------------------------------------
-- Document access is anchored on admin_student_meta.assigned_counsellor_id.
-- On 0001-0022 a counsellor may UPDATE their own caseload row (0004 policy)
-- and nothing stops them changing student_user_id — repointing the row at
-- any student and gaining that student's documents. Reproduced locally on a
-- 0001-0022 database (scripts/security/document-hub.db.test.mjs). This guard
-- makes student_user_id immutable. It is the same function and trigger as the
-- proposed CC-25 migration (create or replace / drop if exists), so applying
-- both, in either order, is harmless.
create or replace function public.admin_student_meta_guard_cc25()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if new.student_user_id is distinct from old.student_user_id then
    raise exception 'The student on a caseload record cannot be changed.' using errcode = '42501';
  end if;
  return new;
end
$fn$;

comment on function public.admin_student_meta_guard_cc25() is
  'CC-25 — BEFORE UPDATE guard on admin_student_meta: student_user_id is immutable (closes a caseload hijack where a counsellor could repoint their own caseload row at any student).';

drop trigger if exists admin_student_meta_guard_cc25 on public.admin_student_meta;
create trigger admin_student_meta_guard_cc25
  before update on public.admin_student_meta
  for each row execute function public.admin_student_meta_guard_cc25();

revoke all on function public.admin_student_meta_guard_cc25() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- PART 1 — Settings and catalogue
-- ----------------------------------------------------------------------------
create table if not exists public.document_hub_settings (
  id boolean primary key default true,
  uploads_enabled boolean not null default false,
  max_file_bytes integer not null default 26214400,
  scanner_engine text,
  scanner_heartbeat_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint document_hub_settings_singleton check (id),
  constraint document_hub_settings_max_bytes check (max_file_bytes between 1024 and 26214400)
);
insert into public.document_hub_settings (id) values (true) on conflict (id) do nothing;

comment on table public.document_hub_settings is
  '0027 — single row. uploads_enabled starts FALSE: an admin turns uploads on only once the malware scanner is operating. Even when enabled, uploads stay closed unless the scanner has sent a heartbeat in the last 10 minutes (document_hub_uploads_open()).';

create table if not exists public.document_types (
  key text primary key,
  label text not null,
  category text not null,
  owner text not null,
  help text,
  max_slots smallint not null default 1,
  variants text[] not null default '{}',
  allowed_mime_types text[] not null default array['application/pdf', 'image/jpeg', 'image/png'],
  max_bytes integer not null default 26214400,
  sort_order integer not null default 100,
  is_active boolean not null default true,
  constraint document_types_key_format check (key ~ '^[a-z0-9_]{2,60}$'),
  constraint document_types_category_check check (category in (
    'identity', 'academic', 'language', 'profile', 'additional',
    'university_admission', 'application_update', 'nextwise_report', 'other_shared')),
  constraint document_types_owner_check check (owner in ('student', 'staff')),
  constraint document_types_owner_category check (
    (owner = 'student' and category in ('identity', 'academic', 'language', 'profile', 'additional'))
    or (owner = 'staff' and category in ('university_admission', 'application_update', 'nextwise_report', 'other_shared'))),
  constraint document_types_slots_check check (max_slots between 1 and 10),
  constraint document_types_mime_check check (
    cardinality(allowed_mime_types) >= 1
    and allowed_mime_types <@ array['application/pdf', 'image/jpeg', 'image/png']),
  constraint document_types_bytes_check check (max_bytes between 1024 and 26214400)
);

comment on table public.document_types is
  '0027 — catalogue of document types. allowed_mime_types is constrained to PDF/JPEG/PNG: any other format needs a security review and a new migration (spec §15). owner=staff types are only ever shared by Nextwise staff; owner=student types are only ever uploaded by the student.';

insert into public.document_types (key, label, category, owner, help, max_slots, variants, sort_order) values
  ('passport', 'Passport', 'identity', 'student', 'The photo and address pages. Requested only once you are preparing applications abroad.', 1, '{}', 10),
  ('class_10_marksheet', 'Class 10 marksheet', 'academic', 'student', null, 1, '{}', 20),
  ('class_10_certificate', 'Class 10 certificate', 'academic', 'student', null, 1, '{}', 21),
  ('class_12_marksheet', 'Class 12 marksheet', 'academic', 'student', null, 1, '{}', 22),
  ('class_12_certificate', 'Class 12 certificate', 'academic', 'student', null, 1, '{}', 23),
  ('diploma_certificate', 'Diploma certificate', 'academic', 'student', null, 1, '{}', 24),
  ('bachelors_transcript', 'Bachelor''s transcripts', 'academic', 'student', 'All semesters available so far, in one file if you can.', 1, '{}', 25),
  ('bachelors_degree', 'Bachelor''s degree certificate', 'academic', 'student', null, 1, '{}', 26),
  ('masters_transcript', 'Master''s transcripts', 'academic', 'student', null, 1, '{}', 27),
  ('masters_degree', 'Master''s degree certificate', 'academic', 'student', null, 1, '{}', 28),
  ('additional_qualification', 'Additional qualification', 'academic', 'student', 'Any other relevant course or certificate.', 3, '{}', 29),
  ('english_test', 'English test score report', 'language', 'student', 'IELTS, TOEFL, PTE or Duolingo — choose which when you upload.', 1, array['IELTS', 'TOEFL', 'PTE', 'Duolingo English Test', 'Other'], 30),
  ('german_certificate', 'German language certificate', 'language', 'student', 'Goethe, TestDaF, telc or DSH.', 1, array['Goethe-Zertifikat', 'TestDaF', 'telc', 'DSH', 'Other'], 31),
  ('other_language', 'Other language certificate', 'language', 'student', null, 2, '{}', 32),
  ('cv', 'Curriculum Vitae', 'profile', 'student', 'Your current CV or résumé.', 1, '{}', 40),
  ('sop', 'Statement of Purpose', 'profile', 'student', null, 1, '{}', 41),
  ('motivation_letter', 'Motivation Letter', 'profile', 'student', null, 1, '{}', 42),
  ('recommendation_letter', 'Letter of Recommendation', 'profile', 'student', null, 3, '{}', 43),
  ('portfolio', 'Portfolio', 'profile', 'student', null, 1, '{}', 44),
  ('work_experience', 'Work experience certificate', 'profile', 'student', null, 3, '{}', 45),
  ('aps_certificate', 'APS certificate', 'additional', 'student', 'Required by German universities for applicants with Indian qualifications.', 1, '{}', 50),
  ('university_form', 'University-specific form', 'additional', 'student', null, 1, '{}', 51),
  ('other_application_document', 'Other application document', 'additional', 'student', null, 5, '{}', 52),
  ('university_offer', 'University offer letter', 'university_admission', 'staff', null, 1, '{}', 60),
  ('conditional_offer', 'Conditional offer letter', 'university_admission', 'staff', null, 1, '{}', 61),
  ('unconditional_offer', 'Unconditional offer letter', 'university_admission', 'staff', null, 1, '{}', 62),
  ('admission_decision', 'Admission decision', 'university_admission', 'staff', null, 1, '{}', 63),
  ('application_acknowledgement', 'Application acknowledgement', 'application_update', 'staff', null, 1, '{}', 64),
  ('submission_confirmation', 'Application submission confirmation', 'application_update', 'staff', null, 1, '{}', 65),
  ('nextwise_pathway_report', 'Nextwise pathway report', 'nextwise_report', 'staff', null, 1, '{}', 66),
  ('personalised_report', 'Personalised report', 'nextwise_report', 'staff', null, 1, '{}', 67),
  ('other_shared', 'Other document', 'other_shared', 'staff', null, 1, '{}', 68)
on conflict (key) do update set
  label = excluded.label, category = excluded.category, owner = excluded.owner, help = excluded.help,
  max_slots = excluded.max_slots, variants = excluded.variants, sort_order = excluded.sort_order;

-- ----------------------------------------------------------------------------
-- PART 2 — Requirement rules (database-backed checklist, spec §12)
-- ----------------------------------------------------------------------------
-- A rule applies when every condition that is set holds:
--   tied_level      the student holds that education level (student_education,
--                   or implied by student_profiles.current_status);
--   tied_completed  ...and has completed it (certificates only exist then);
--   min/max_level   the highest level held;   min_intended: the qualification
--                   being aimed for (from applications, else next level);
--   destinations    any destination country matches (case-insensitive);
--   abroad_only     the student plans to study abroad;
--   needs_application  the student has an application in progress;
--   per_application one checklist line per application in progress;
--   current_status  the student's current status is one of these.
-- Stages: first_review (needed for the first counselling review), applications,
-- later, optional. Sensitive documents (passport) are never first_review.
create table if not exists public.document_requirement_rules (
  rule_key text primary key,
  document_type text not null references public.document_types (key),
  stage text not null,
  tied_level text,
  tied_completed boolean not null default false,
  min_level smallint,
  max_level smallint,
  min_intended smallint,
  destinations text[],
  abroad_only boolean not null default false,
  needs_application boolean not null default false,
  per_application boolean not null default false,
  current_status text[],
  is_active boolean not null default true,
  constraint document_requirement_rules_stage_check check (stage in ('first_review', 'applications', 'later', 'optional')),
  constraint document_requirement_rules_level_check check (
    tied_level is null or tied_level in ('class_10', 'class_12', 'diploma', 'bachelors', 'masters', 'phd'))
);

insert into public.document_requirement_rules
  (rule_key, document_type, stage, tied_level, tied_completed, min_level, min_intended, destinations, abroad_only, needs_application, per_application, current_status) values
  ('fr_class_10_marksheet', 'class_10_marksheet', 'first_review', 'class_10', false, null, null, null, false, false, false, null),
  ('fr_class_12_marksheet', 'class_12_marksheet', 'first_review', 'class_12', false, null, null, null, false, false, false, null),
  ('fr_bachelors_transcript', 'bachelors_transcript', 'first_review', 'bachelors', false, null, null, null, false, false, false, null),
  ('fr_masters_transcript', 'masters_transcript', 'first_review', 'masters', false, null, null, null, false, false, false, null),
  ('fr_diploma_certificate', 'diploma_certificate', 'first_review', 'diploma', true, null, null, null, false, false, false, null),
  ('fr_cv', 'cv', 'first_review', null, false, 2, null, null, false, false, false, null),
  ('fr_work_experience', 'work_experience', 'first_review', null, false, null, null, null, false, false, false, array['working']),
  ('ap_class_10_certificate', 'class_10_certificate', 'applications', 'class_10', true, null, null, null, false, true, false, null),
  ('ap_class_12_certificate', 'class_12_certificate', 'applications', 'class_12', true, null, null, null, false, true, false, null),
  ('ap_bachelors_degree', 'bachelors_degree', 'applications', 'bachelors', true, null, null, null, false, true, false, null),
  ('ap_masters_degree', 'masters_degree', 'applications', 'masters', true, null, null, null, false, true, false, null),
  ('ap_passport', 'passport', 'applications', null, false, null, null, null, true, true, false, null),
  ('ap_english_test', 'english_test', 'applications', null, false, null, null, null, true, true, false, null),
  ('ap_sop', 'sop', 'applications', null, false, null, 3, null, false, true, false, null),
  ('ap_recommendation_letter', 'recommendation_letter', 'applications', null, false, null, 4, null, false, true, false, null),
  ('ap_motivation_letter', 'motivation_letter', 'applications', null, false, null, null, array['germany', 'austria', 'switzerland', 'netherlands', 'france'], false, true, false, null),
  ('ap_aps_certificate', 'aps_certificate', 'applications', null, false, null, null, array['germany'], true, true, false, null),
  ('ap_university_form', 'university_form', 'applications', null, false, null, null, null, false, true, true, null),
  ('lt_german_certificate', 'german_certificate', 'later', null, false, null, null, array['germany', 'austria', 'switzerland'], true, false, false, null),
  ('op_portfolio', 'portfolio', 'optional', null, false, null, null, null, false, false, false, null),
  ('op_additional_qualification', 'additional_qualification', 'optional', null, false, null, null, null, false, false, false, null),
  ('op_other_language', 'other_language', 'optional', null, false, null, null, null, false, false, false, null),
  ('op_work_experience', 'work_experience', 'optional', null, false, 3, null, null, false, false, false, null),
  ('op_other_application_document', 'other_application_document', 'optional', null, false, null, null, null, false, true, false, null)
on conflict (rule_key) do update set
  document_type = excluded.document_type, stage = excluded.stage, tied_level = excluded.tied_level,
  tied_completed = excluded.tied_completed, min_level = excluded.min_level, min_intended = excluded.min_intended,
  destinations = excluded.destinations, abroad_only = excluded.abroad_only,
  needs_application = excluded.needs_application, per_application = excluded.per_application,
  current_status = excluded.current_status;

create table if not exists public.student_document_requirements (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users (id) on delete cascade,
  document_type text not null references public.document_types (key),
  application_id uuid references public.applications (id) on delete cascade,
  stage text not null default 'applications',
  mode text not null default 'require',
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint student_document_requirements_stage_check check (stage in ('first_review', 'applications', 'later', 'optional')),
  constraint student_document_requirements_mode_check check (mode in ('require', 'waive')),
  constraint student_document_requirements_note_check check (note is null or length(note) <= 300)
);
create unique index if not exists student_document_requirements_one
  on public.student_document_requirements (student_user_id, document_type, coalesce(application_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ----------------------------------------------------------------------------
-- PART 3 — Documents, files, reviews, shared documents, intents, events
-- ----------------------------------------------------------------------------
create table if not exists public.student_documents (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users (id) on delete cascade,
  document_type text not null references public.document_types (key),
  application_id uuid references public.applications (id) on delete set null,
  slot smallint not null default 1,
  variant text,
  status text not null default 'submitted',
  correction_message text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  current_file_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_documents_status_check check (status in ('submitted', 'under_review', 'accepted_for_counselling', 'replacement_required')),
  constraint student_documents_slot_check check (slot between 1 and 10),
  constraint student_documents_variant_check check (variant is null or length(variant) <= 60),
  constraint student_documents_message_check check (correction_message is null or length(correction_message) between 10 and 1000)
);
create unique index if not exists student_documents_one_per_slot
  on public.student_documents (student_user_id, document_type, coalesce(application_id, '00000000-0000-0000-0000-000000000000'::uuid), slot);
create index if not exists student_documents_student_idx on public.student_documents (student_user_id);

comment on column public.student_documents.status is
  '0027 — persisted review status. "Not uploaded" = no row or no current file; "Uploading" is the in-browser transfer (an open upload intent); "Superseded" is recorded per file version (document_files.outcome). Accepted for counselling means acceptable for Nextwise counselling purposes only — never an official academic or legal verification.';

create table if not exists public.shared_documents (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users (id) on delete cascade,
  document_type text not null references public.document_types (key),
  title text not null,
  issuer_type text not null,
  issuer_name text not null,
  university_id uuid references public.universities (id) on delete set null,
  university_name text,
  programme text,
  application_id uuid references public.applications (id) on delete set null,
  offer_type text,
  note text,
  visibility text not null default 'draft',
  current_file_id uuid,
  idempotency_key text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  withdrawn_by uuid references auth.users (id) on delete set null,
  withdrawn_at timestamptz,
  withdrawn_reason text,
  updated_at timestamptz not null default now(),
  constraint shared_documents_title_check check (length(title) between 3 and 200),
  constraint shared_documents_issuer_type_check check (issuer_type in ('university', 'nextwise', 'other')),
  constraint shared_documents_issuer_name_check check (length(issuer_name) between 2 and 200),
  constraint shared_documents_programme_check check (programme is null or length(programme) <= 200),
  constraint shared_documents_offer_type_check check (offer_type is null or offer_type in ('conditional', 'unconditional')),
  constraint shared_documents_note_check check (note is null or length(note) <= 500),
  constraint shared_documents_visibility_check check (visibility in ('draft', 'published', 'withdrawn')),
  constraint shared_documents_published_check check (visibility = 'draft' or published_at is not null),
  constraint shared_documents_key_check check (length(idempotency_key) between 8 and 100)
);
create unique index if not exists shared_documents_idempotency on public.shared_documents (created_by, idempotency_key);
create index if not exists shared_documents_student_idx on public.shared_documents (student_user_id);

comment on table public.shared_documents is
  '0027 — documents shared WITH a student by Nextwise staff. issuer_* records who issued the document (e.g. the university for an offer letter); created_by/published_by record which staff member shared it. Nextwise shares a university''s document — it never claims to have issued it. Publishing never changes applications.stage or decision_status.';

create table if not exists public.document_files (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid references public.student_documents (id) on delete cascade,
  shared_document_id uuid references public.shared_documents (id) on delete cascade,
  version integer not null,
  bucket text not null default 'document-quarantine',
  storage_path text not null,
  file_name text not null,
  declared_mime text not null,
  size_bytes bigint not null,
  uploader_user_id uuid references auth.users (id) on delete set null,
  uploader_role text not null,
  scan_status text not null default 'pending',
  scan_engine text,
  scan_detail text,
  scanned_at timestamptz,
  outcome text not null default 'current',
  prev_status text,
  prev_message text,
  created_at timestamptz not null default now(),
  constraint document_files_parent_check check ((document_id is null) <> (shared_document_id is null)),
  constraint document_files_bucket_check check (bucket in ('document-quarantine', 'student-documents')),
  constraint document_files_clean_bucket check (bucket = 'student-documents' or scan_status <> 'clean'),
  constraint document_files_mime_check check (declared_mime in ('application/pdf', 'image/jpeg', 'image/png')),
  constraint document_files_size_check check (size_bytes between 1 and 26214400),
  constraint document_files_name_check check (length(file_name) between 1 and 200),
  constraint document_files_role_check check (uploader_role in ('student', 'counsellor', 'admin')),
  constraint document_files_scan_check check (scan_status in ('pending', 'clean', 'rejected')),
  constraint document_files_outcome_check check (outcome in ('current', 'replacement_requested', 'superseded', 'rejected', 'withdrawn')),
  constraint document_files_version_check check (version >= 1)
);
create unique index if not exists document_files_path on public.document_files (bucket, storage_path);
create unique index if not exists document_files_doc_version on public.document_files (document_id, version) where document_id is not null;
create unique index if not exists document_files_shared_version on public.document_files (shared_document_id, version) where shared_document_id is not null;
create index if not exists document_files_pending on public.document_files (created_at) where scan_status = 'pending';

comment on table public.document_files is
  '0027 — every uploaded file version. Never deleted on replacement: the previous version is kept with outcome superseded/replacement_requested. scan_status starts pending; only the scanner (service role) can set clean or rejected. A file is only previewable/downloadable when clean.';

do $fk$ begin
  if not exists (select 1 from pg_constraint where conname = 'student_documents_current_file_fk') then
    alter table public.student_documents add constraint student_documents_current_file_fk
      foreign key (current_file_id) references public.document_files (id) on delete set null deferrable initially deferred;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shared_documents_current_file_fk') then
    alter table public.shared_documents add constraint shared_documents_current_file_fk
      foreign key (current_file_id) references public.document_files (id) on delete set null deferrable initially deferred;
  end if;
end $fk$;

create table if not exists public.document_reviews (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.student_documents (id) on delete cascade,
  file_id uuid references public.document_files (id) on delete set null,
  from_status text not null,
  to_status text not null,
  message text,
  reviewer_user_id uuid references auth.users (id) on delete set null,
  reviewer_role text not null,
  created_at timestamptz not null default now()
);
create index if not exists document_reviews_document_idx on public.document_reviews (document_id);

create table if not exists public.document_upload_intents (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  purpose text not null,
  document_type text not null references public.document_types (key),
  application_id uuid references public.applications (id) on delete set null,
  slot smallint not null default 1,
  variant text,
  shared_document_id uuid references public.shared_documents (id) on delete cascade,
  quarantine_path text not null unique,
  file_name text not null,
  declared_mime text not null,
  size_bytes bigint not null,
  request_key text not null,
  status text not null default 'open',
  file_id uuid references public.document_files (id) on delete set null,
  expires_at timestamptz not null default now() + interval '30 minutes',
  created_at timestamptz not null default now(),
  constraint document_upload_intents_purpose_check check (purpose in ('student', 'share')),
  constraint document_upload_intents_status_check check (status in ('open', 'finalised', 'expired')),
  constraint document_upload_intents_key_check check (length(request_key) between 8 and 100)
);
create unique index if not exists document_upload_intents_request on public.document_upload_intents (created_by, request_key);
create index if not exists document_upload_intents_open on public.document_upload_intents (expires_at) where status = 'open';

create table if not exists public.document_events (
  id bigint generated always as identity primary key,
  student_user_id uuid not null,
  actor_user_id uuid,
  actor_role text not null,
  event text not null,
  document_id uuid,
  shared_document_id uuid,
  file_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists document_events_student_idx on public.document_events (student_user_id, created_at desc);

comment on table public.document_events is
  '0027 — append-only audit trail: upload, finalise, scan result, review, publication, withdrawal, file opened (preview/download links issued, including staff access). No file names or contents are recorded; ids only. student_user_id deliberately has no foreign key so the trail is not removed by cascades.';

create table if not exists public.student_notifications (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  link text not null,
  dedupe_key text not null unique,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint student_notifications_kind_check check (kind in ('document_shared', 'admission_document', 'replacement_requested', 'upload_rejected')),
  constraint student_notifications_link_check check (link ~ '^/studio/documents(\?[a-z0-9=&_-]{0,120})?$'),
  constraint student_notifications_title_check check (length(title) <= 120 and length(body) <= 300)
);
create index if not exists student_notifications_student_idx on public.student_notifications (student_user_id, created_at desc);

comment on table public.student_notifications is
  '0027 — in-app notifications for the Document Hub. The repository''s existing notification code (src/lib/notifications) builds outbound email/SMS-style messages and has no in-app store, so this is the first in-app table. dedupe_key makes retries idempotent. link is constrained to a Document Hub route: a notification can never carry a storage URL.';

-- updated_at triggers (public.set_updated_at() is from 0001)
drop trigger if exists set_student_documents_updated_at on public.student_documents;
create trigger set_student_documents_updated_at before update on public.student_documents
  for each row execute function public.set_updated_at();
drop trigger if exists set_shared_documents_updated_at on public.shared_documents;
create trigger set_shared_documents_updated_at before update on public.shared_documents
  for each row execute function public.set_updated_at();

-- Append-only: reviews and events can never be edited or deleted directly.
-- (pg_trigger_depth() > 1 = removal by a foreign-key cascade when the parent
-- account/document itself is deleted, which is allowed.)
create or replace function public.document_hub_append_only()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'Document Hub history cannot be changed.' using errcode = '42501';
end
$fn$;
revoke all on function public.document_hub_append_only() from public, anon, authenticated;

drop trigger if exists document_reviews_append_only on public.document_reviews;
create trigger document_reviews_append_only before update or delete on public.document_reviews
  for each row execute function public.document_hub_append_only();
drop trigger if exists document_events_append_only on public.document_events;
create trigger document_events_append_only before update or delete on public.document_events
  for each row execute function public.document_hub_append_only();

-- RLS on, and no grants to client roles: every read and write is through the
-- SECURITY DEFINER functions below. (Not FORCE, matching 0018: the functions
-- run as the table owner.)
alter table public.document_hub_settings enable row level security;
alter table public.document_types enable row level security;
alter table public.document_requirement_rules enable row level security;
alter table public.student_document_requirements enable row level security;
alter table public.student_documents enable row level security;
alter table public.shared_documents enable row level security;
alter table public.document_files enable row level security;
alter table public.document_reviews enable row level security;
alter table public.document_upload_intents enable row level security;
alter table public.document_events enable row level security;
alter table public.student_notifications enable row level security;

revoke all on table
  public.document_hub_settings, public.document_types, public.document_requirement_rules,
  public.student_document_requirements, public.student_documents, public.shared_documents,
  public.document_files, public.document_reviews, public.document_upload_intents,
  public.document_events, public.student_notifications
  from anon, authenticated;
revoke all on sequence public.document_events_id_seq from anon, authenticated;

-- ----------------------------------------------------------------------------
-- PART 4 — Helpers
-- ----------------------------------------------------------------------------
-- The caller's Document Hub role: 'admin' (super_admin/admin), 'counsellor'
-- (counsellor role AND an active counsellors row), otherwise 'student'.
create or replace function public.document_hub_actor_role()
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when auth.uid() is null then null
    when public.is_admin_role(array['super_admin', 'admin']) then 'admin'
    when public.is_admin_role(array['counsellor'])
      and exists (select 1 from public.counsellors c where c.user_id = auth.uid() and c.is_active) then 'counsellor'
    else 'student'
  end;
$fn$;

-- True when the caller may see and act on this student's documents: admin, or
-- the ACTIVE counsellor assigned on the student's caseload row.
create or replace function public.document_hub_staff_can_access(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select auth.uid() is not null and p_student is not null and (
    public.is_admin_role(array['super_admin', 'admin'])
    or (
      public.is_admin_role(array['counsellor'])
      and exists (
        select 1
        from public.admin_student_meta m
        join public.counsellors c on c.id = m.assigned_counsellor_id
        where m.student_user_id = p_student
          and c.user_id = auth.uid()
          and c.is_active
      )
    )
  );
$fn$;

create or replace function public.document_hub_uploads_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce((
    select s.uploads_enabled
       and s.scanner_heartbeat_at is not null
       and s.scanner_heartbeat_at > now() - interval '10 minutes'
    from public.document_hub_settings s where s.id
  ), false);
$fn$;

create or replace function public.document_hub_log(
  p_student uuid, p_event text, p_document uuid, p_shared uuid, p_file uuid, p_detail jsonb)
returns void
language sql
security definer
set search_path = ''
as $fn$
  insert into public.document_events (student_user_id, actor_user_id, actor_role, event, document_id, shared_document_id, file_id, detail)
  values (p_student, auth.uid(), coalesce(public.document_hub_actor_role(), 'system'), p_event, p_document, p_shared, p_file, coalesce(p_detail, '{}'::jsonb));
$fn$;

create or replace function public.document_hub_level(p_level text)
returns smallint
language sql
immutable
set search_path = ''
as $fn$
  select case p_level
    when 'class_10' then 1 when 'class_12' then 2 when 'diploma' then 2
    when 'bachelors' then 3 when 'masters' then 4 when 'phd' then 5
    when 'undergraduate' then 3 when 'postgraduate' then 4 when 'doctorate' then 5
    else null end::smallint;
$fn$;

-- The checklist for one student, computed from database rules + staff rows.
create or replace function public.document_hub_checklist(p_student uuid)
returns table (
  document_type text, stage text, application_id uuid, source text, note text,
  label text, category text, help text, max_slots smallint, variants text[],
  allowed_mime_types text[], max_bytes integer, university_name text)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_status text;
  v_held text[];
  v_done text[];
  v_max smallint;
  v_intended smallint;
  v_dest text[];
  v_abroad boolean;
  v_in_progress boolean;
begin
  select sp.current_status into v_status from public.student_profiles sp where sp.user_id = p_student;

  select coalesce(array_agg(distinct e.education_level), '{}'),
         coalesce(array_agg(distinct e.education_level) filter (where e.status = 'completed'), '{}')
    into v_held, v_done
    from public.student_education e where e.user_id = p_student and e.education_level <> 'other';
  -- Levels implied by the self-reported current status (when education rows are missing).
  v_held := v_held || case v_status
    when 'school_12' then array['class_10']
    when 'diploma' then array['class_10']
    when 'undergraduate' then array['class_10', 'class_12']
    when 'gap_year' then array['class_10', 'class_12']
    when 'working' then array['class_10', 'class_12']
    when 'postgraduate' then array['class_10', 'class_12', 'bachelors']
    else array[]::text[] end;
  v_done := v_done || case v_status
    when 'school_12' then array['class_10']
    when 'diploma' then array['class_10']
    when 'undergraduate' then array['class_10', 'class_12']
    when 'gap_year' then array['class_10', 'class_12']
    when 'working' then array['class_10', 'class_12']
    when 'postgraduate' then array['class_10', 'class_12', 'bachelors']
    else array[]::text[] end;
  select max(public.document_hub_level(x)) into v_max from unnest(v_held) x;

  select max(public.document_hub_level(c.education_level)) into v_intended
    from public.applications a join public.courses c on c.id = a.course_id
    where a.student_user_id = p_student and a.stage not in ('rejected', 'withdrawn');
  v_intended := coalesce(v_intended, least(greatest(coalesce(v_max, 1), 2) + 1, 5));

  select coalesce(array_agg(distinct lower(trim(d))), '{}') into v_dest from (
    select unnest(sp.preferred_study_destinations) d from public.student_study_preferences sp where sp.user_id = p_student
    union all
    select u.country from public.applications a join public.universities u on u.id = a.university_id
      where a.student_user_id = p_student and a.stage not in ('rejected', 'withdrawn') and u.country is not null
  ) s where d is not null and trim(d) <> '';

  v_abroad := exists (select 1 from public.student_study_preferences sp where sp.user_id = p_student and sp.study_abroad in ('yes', 'maybe'))
    or exists (select 1 from unnest(v_dest) d where d <> 'india');
  v_in_progress := exists (select 1 from public.applications a where a.student_user_id = p_student
    and a.stage in ('preparing', 'ready_to_submit', 'submitted', 'under_review', 'interview', 'decision_pending', 'offer_received'));

  return query
  with matched as (
    select r.document_type, r.stage, null::uuid as application_id, 'rule'::text as source, null::text as note
    from public.document_requirement_rules r
    where r.is_active and not r.per_application
      and (r.tied_level is null or r.tied_level = any (v_held))
      and (not r.tied_completed or r.tied_level is null or r.tied_level = any (v_done))
      and (r.min_level is null or coalesce(v_max, 0) >= r.min_level)
      and (r.max_level is null or coalesce(v_max, 0) <= r.max_level)
      and (r.min_intended is null or v_intended >= r.min_intended)
      and (r.destinations is null or r.destinations && v_dest)
      and (not r.abroad_only or v_abroad)
      and (not r.needs_application or v_in_progress)
      and (r.current_status is null or v_status = any (r.current_status))
    union all
    select r.document_type, r.stage, a.id, 'rule', null
    from public.document_requirement_rules r
    join public.applications a on a.student_user_id = p_student
      and a.stage in ('preparing', 'ready_to_submit', 'submitted', 'under_review', 'interview', 'decision_pending', 'offer_received')
    where r.is_active and r.per_application
    union all
    select q.document_type, q.stage, q.application_id, 'staff', q.note
    from public.student_document_requirements q
    where q.student_user_id = p_student and q.mode = 'require'
  ),
  ranked as (
    select m.*, row_number() over (
      partition by m.document_type, m.application_id
      order by (m.source = 'staff') desc,
        array_position(array['first_review', 'applications', 'later', 'optional'], m.stage)) as rn
    from matched m
  )
  select k.document_type, k.stage, k.application_id, k.source, k.note,
         t.label, t.category, t.help, t.max_slots, t.variants, t.allowed_mime_types,
         least(t.max_bytes, (select s.max_file_bytes from public.document_hub_settings s where s.id)),
         un.name
  from ranked k
  join public.document_types t on t.key = k.document_type and t.is_active and t.owner = 'student'
  left join public.applications ap on ap.id = k.application_id
  left join public.universities un on un.id = ap.university_id
  where k.rn = 1
    and not exists (
      select 1 from public.student_document_requirements w
      where w.student_user_id = p_student and w.mode = 'waive' and w.document_type = k.document_type
        and w.application_id is not distinct from k.application_id)
  order by array_position(array['first_review', 'applications', 'later', 'optional'], k.stage), t.sort_order, un.name;
end
$fn$;

create or replace function public.document_hub_file_json(f public.document_files)
returns jsonb
language sql
stable
set search_path = ''
as $fn$
  select jsonb_build_object(
    'id', f.id, 'version', f.version, 'file_name', f.file_name, 'mime', f.declared_mime,
    'size', f.size_bytes, 'uploaded_at', f.created_at, 'uploader_role', f.uploader_role,
    'scan_status', f.scan_status, 'outcome', f.outcome);
$fn$;

-- Everything the Hub page needs, for the student themself (p_staff = false)
-- or for a staff member who has already passed document_hub_staff_can_access.
create or replace function public.document_hub_snapshot(p_student uuid, p_staff boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $fn$
  select jsonb_build_object(
    'uploads_open', public.document_hub_uploads_open(),
    'max_file_bytes', (select s.max_file_bytes from public.document_hub_settings s where s.id),
    'checklist', coalesce((select jsonb_agg(to_jsonb(c)) from public.document_hub_checklist(p_student) c), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'document_type', d.document_type, 'label', t.label, 'category', t.category,
        'application_id', d.application_id, 'slot', d.slot, 'variant', d.variant, 'status', d.status,
        'correction_message', d.correction_message, 'reviewed_at', d.reviewed_at, 'updated_at', d.updated_at,
        'current_file_id', d.current_file_id,
        'files', coalesce((
          select jsonb_agg(public.document_hub_file_json(f) order by f.version desc)
          from public.document_files f
          where f.document_id = d.id and (p_staff or f.scan_status <> 'rejected')), '[]'::jsonb),
        'reviews', case when p_staff then coalesce((
          select jsonb_agg(jsonb_build_object('from', r.from_status, 'to', r.to_status, 'message', r.message,
            'role', r.reviewer_role, 'at', r.created_at, 'file_id', r.file_id) order by r.created_at desc)
          from public.document_reviews r where r.document_id = d.id), '[]'::jsonb) else null end
      ) order by t.sort_order, d.slot)
      from public.student_documents d join public.document_types t on t.key = d.document_type
      where d.student_user_id = p_student), '[]'::jsonb),
    'shared', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'document_type', s.document_type, 'label', t.label, 'category', t.category,
        'title', s.title, 'issuer_type', s.issuer_type, 'issuer_name', s.issuer_name,
        'university_id', s.university_id, 'university_name', s.university_name, 'programme', s.programme,
        'application_id', s.application_id, 'offer_type', s.offer_type, 'note', s.note,
        'visibility', s.visibility, 'created_at', s.created_at, 'published_at', s.published_at,
        'current_file', (select public.document_hub_file_json(f) from public.document_files f where f.id = s.current_file_id)
      ) order by coalesce(s.published_at, s.created_at) desc)
      from public.shared_documents s join public.document_types t on t.key = s.document_type
      where s.student_user_id = p_student and (p_staff or s.visibility = 'published')), '[]'::jsonb),
    'requirements', case when p_staff then coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'document_type', q.document_type, 'application_id', q.application_id,
        'stage', q.stage, 'mode', q.mode, 'note', q.note, 'created_at', q.created_at) order by q.created_at)
      from public.student_document_requirements q where q.student_user_id = p_student), '[]'::jsonb) else null end,
    'notifications', case when p_staff then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body,
        'link', n.link, 'read', n.read_at is not null, 'created_at', n.created_at) order by n.created_at desc)
      from (select * from public.student_notifications n0 where n0.student_user_id = p_student
            order by n0.created_at desc limit 30) n), '[]'::jsonb) end
  );
$fn$;

-- Extension must match the declared type (lower-case, final extension only).
create or replace function public.document_hub_name_matches(p_name text, p_mime text)
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  select case p_mime
    when 'application/pdf' then lower(p_name) ~ '\.pdf$'
    when 'image/jpeg' then lower(p_name) ~ '\.(jpe?g)$'
    when 'image/png' then lower(p_name) ~ '\.png$'
    else false end;
$fn$;

-- Display-safe file name: no path separators or control characters, max 200.
create or replace function public.document_hub_safe_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $fn$
  select left(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'), '[/\\]', '_', 'g'), 200);
$fn$;

-- ----------------------------------------------------------------------------
-- PART 5 — Student functions
-- ----------------------------------------------------------------------------
create or replace function public.document_hub_get_mine()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if auth.uid() is null then
    raise exception 'Sign in to view your documents.' using errcode = '42501';
  end if;
  return public.document_hub_snapshot(auth.uid(), false);
end
$fn$;

-- Shared validation for any upload reservation. Raises a safe message.
create or replace function public.document_hub_check_file(
  p_type public.document_types, p_file_name text, p_mime text, p_size bigint)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_max integer := (select least(p_type.max_bytes, s.max_file_bytes) from public.document_hub_settings s where s.id);
begin
  if p_file_name is null or length(trim(p_file_name)) = 0 or length(p_file_name) > 255 then
    raise exception 'The file name is missing or too long.' using errcode = '22023';
  end if;
  if p_mime is null or not (p_mime = any (p_type.allowed_mime_types)) then
    raise exception 'This file type is not accepted. Upload a PDF, JPEG or PNG.' using errcode = '22023';
  end if;
  if not public.document_hub_name_matches(p_file_name, p_mime) then
    raise exception 'The file extension does not match its type.' using errcode = '22023';
  end if;
  if p_size is null or p_size < 1 then
    raise exception 'The file is empty.' using errcode = '22023';
  end if;
  if p_size > v_max then
    raise exception 'The file is larger than the % MB limit.', round(v_max / 1048576.0, 1) using errcode = '22023';
  end if;
end
$fn$;

create or replace function public.document_hub_create_my_upload(
  p_document_type text, p_application_id uuid, p_slot integer, p_variant text,
  p_file_name text, p_mime text, p_size bigint, p_request_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_type public.document_types;
  v_slot smallint := coalesce(p_slot, 1);
  v_doc public.student_documents;
  v_intent public.document_upload_intents;
  v_id uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'Sign in to upload documents.' using errcode = '42501';
  end if;
  if p_request_key is null or length(p_request_key) not between 8 and 100 then
    raise exception 'Upload request is missing its key.' using errcode = '22023';
  end if;
  -- Retry of the same request: return the same reservation.
  select * into v_intent from public.document_upload_intents
    where created_by = v_uid and request_key = p_request_key;
  if found then
    if v_intent.status <> 'open' or v_intent.expires_at < now() then
      raise exception 'This upload has already finished or expired. Start a new upload.' using errcode = '22023';
    end if;
    return jsonb_build_object('intent_id', v_intent.id, 'bucket', 'document-quarantine',
      'path', v_intent.quarantine_path, 'expires_at', v_intent.expires_at);
  end if;
  if not public.document_hub_uploads_open() then
    raise exception 'Document uploads are not open yet.' using errcode = '55000';
  end if;
  if (select count(*) from public.document_upload_intents
      where created_by = v_uid and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many uploads in the last hour. Please try again later.' using errcode = '54000';
  end if;

  select * into v_type from public.document_types where key = p_document_type and is_active and owner = 'student';
  if not found then
    raise exception 'This document type cannot be uploaded here.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.document_hub_checklist(v_uid) c
                 where c.document_type = p_document_type and c.application_id is not distinct from p_application_id) then
    raise exception 'This document is not on your checklist.' using errcode = '22023';
  end if;
  if v_slot < 1 or v_slot > v_type.max_slots then
    raise exception 'Invalid document slot.' using errcode = '22023';
  end if;
  if cardinality(v_type.variants) > 0 and (p_variant is null or not (p_variant = any (v_type.variants))) then
    raise exception 'Choose which kind of document this is.' using errcode = '22023';
  end if;
  if cardinality(v_type.variants) = 0 and p_variant is not null then
    raise exception 'This document type has no options.' using errcode = '22023';
  end if;
  perform public.document_hub_check_file(v_type, p_file_name, p_mime, p_size);

  select * into v_doc from public.student_documents d
    where d.student_user_id = v_uid and d.document_type = p_document_type
      and d.application_id is not distinct from p_application_id and d.slot = v_slot;
  if found then
    if v_doc.status = 'accepted_for_counselling' then
      raise exception 'This document has been accepted. Ask your counsellor if it needs to change.' using errcode = '22023';
    end if;
    if exists (select 1 from public.document_files f where f.document_id = v_doc.id and f.scan_status = 'pending') then
      raise exception 'Your last upload for this document is still being checked. Try again in a few minutes.' using errcode = '55000';
    end if;
  end if;

  insert into public.document_upload_intents (id, student_user_id, created_by, purpose, document_type, application_id,
    slot, variant, quarantine_path, file_name, declared_mime, size_bytes, request_key)
  values (v_id, v_uid, v_uid, 'student', p_document_type, p_application_id, v_slot, p_variant,
    v_id::text || '/' || gen_random_uuid()::text, public.document_hub_safe_name(p_file_name), p_mime, p_size, p_request_key)
  returning * into v_intent;
  perform public.document_hub_log(v_uid, 'upload_started', v_doc.id, null, null, jsonb_build_object('intent', v_intent.id));
  return jsonb_build_object('intent_id', v_intent.id, 'bucket', 'document-quarantine',
    'path', v_intent.quarantine_path, 'expires_at', v_intent.expires_at);
end
$fn$;

-- Internal: verify the stored object and record the new file version.
create or replace function public.document_hub_finalise_intent(p_intent uuid, p_purpose text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_i public.document_upload_intents;
  v_obj record;
  v_doc public.student_documents;
  v_file_id uuid := gen_random_uuid();
  v_version integer;
  v_role text := public.document_hub_actor_role();
begin
  select * into v_i from public.document_upload_intents where id = p_intent and created_by = v_uid for update;
  if not found or v_i.purpose <> p_purpose then
    raise exception 'Upload not found.' using errcode = 'P0002';
  end if;
  if v_i.status = 'finalised' then
    return v_i.file_id; -- retry: already done
  end if;
  if v_i.status <> 'open' or v_i.expires_at < now() then
    raise exception 'This upload expired. Please upload the file again.' using errcode = '22023';
  end if;
  select o.metadata into v_obj from storage.objects o
    where o.bucket_id = 'document-quarantine' and o.name = v_i.quarantine_path;
  if not found then
    raise exception 'The file has not arrived yet. Please upload it again.' using errcode = '22023';
  end if;
  if coalesce((v_obj.metadata ->> 'size')::bigint, -1) <> v_i.size_bytes
     or coalesce(v_obj.metadata ->> 'mimetype', '') <> v_i.declared_mime then
    raise exception 'The stored file does not match the upload request. Please upload it again.' using errcode = '22023';
  end if;

  if p_purpose = 'student' then
    insert into public.student_documents (student_user_id, document_type, application_id, slot, variant, status)
      values (v_i.student_user_id, v_i.document_type, v_i.application_id, v_i.slot, v_i.variant, 'submitted')
      on conflict do nothing;
    select * into v_doc from public.student_documents d
      where d.student_user_id = v_i.student_user_id and d.document_type = v_i.document_type
        and d.application_id is not distinct from v_i.application_id and d.slot = v_i.slot
      for update;
    if v_doc.status = 'accepted_for_counselling' then
      raise exception 'This document has been accepted. Ask your counsellor if it needs to change.' using errcode = '22023';
    end if;
    select coalesce(max(f.version), 0) + 1 into v_version from public.document_files f where f.document_id = v_doc.id;
    insert into public.document_files (id, student_user_id, document_id, version, bucket, storage_path, file_name,
      declared_mime, size_bytes, uploader_user_id, uploader_role, prev_status, prev_message)
    values (v_file_id, v_i.student_user_id, v_doc.id, v_version, 'document-quarantine', v_i.quarantine_path, v_i.file_name,
      v_i.declared_mime, v_i.size_bytes, v_uid, 'student',
      case when v_doc.current_file_id is null then null else v_doc.status end,
      case when v_doc.current_file_id is null then null else v_doc.correction_message end);
    update public.document_files f
      set outcome = case when v_doc.status = 'replacement_required' then 'replacement_requested' else 'superseded' end
      where f.document_id = v_doc.id and f.id <> v_file_id and f.outcome = 'current';
    update public.student_documents
      set current_file_id = v_file_id, status = 'submitted', correction_message = null,
          variant = v_i.variant, reviewed_by = null, reviewed_at = null
      where id = v_doc.id;
    perform public.document_hub_log(v_i.student_user_id, 'uploaded', v_doc.id, null, v_file_id,
      jsonb_build_object('version', v_version));
  else
    select coalesce(max(f.version), 0) + 1 into v_version from public.document_files f where f.shared_document_id = v_i.shared_document_id;
    if exists (select 1 from public.shared_documents s where s.id = v_i.shared_document_id and s.visibility <> 'draft') then
      raise exception 'A published document cannot be changed. Withdraw it and share a new one.' using errcode = '22023';
    end if;
    insert into public.document_files (id, student_user_id, shared_document_id, version, bucket, storage_path, file_name,
      declared_mime, size_bytes, uploader_user_id, uploader_role)
    values (v_file_id, v_i.student_user_id, v_i.shared_document_id, v_version, 'document-quarantine', v_i.quarantine_path,
      v_i.file_name, v_i.declared_mime, v_i.size_bytes, v_uid, v_role);
    update public.document_files f set outcome = 'superseded'
      where f.shared_document_id = v_i.shared_document_id and f.id <> v_file_id and f.outcome = 'current';
    update public.shared_documents set current_file_id = v_file_id where id = v_i.shared_document_id;
    perform public.document_hub_log(v_i.student_user_id, 'share_uploaded', null, v_i.shared_document_id, v_file_id,
      jsonb_build_object('version', v_version));
  end if;
  update public.document_upload_intents set status = 'finalised', file_id = v_file_id where id = v_i.id;
  return v_file_id;
end
$fn$;

create or replace function public.document_hub_finalise_my_upload(p_intent_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_file uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to upload documents.' using errcode = '42501';
  end if;
  v_file := public.document_hub_finalise_intent(p_intent_id, 'student');
  return jsonb_build_object('file_id', v_file, 'scan_status',
    (select f.scan_status from public.document_files f where f.id = v_file));
end
$fn$;

-- Authorises opening ONE clean file and returns where it is. The web server
-- then creates a short-lived signed URL with the caller's own session, which
-- storage checks again through document_hub_storage_can_read().
create or replace function public.document_hub_open_file(p_file_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  f public.document_files;
  v_ok boolean := false;
begin
  if v_uid is null then
    raise exception 'Sign in to open documents.' using errcode = '42501';
  end if;
  select * into f from public.document_files where id = p_file_id;
  if found and f.scan_status = 'clean' and f.bucket = 'student-documents' and f.outcome <> 'rejected' then
    if f.student_user_id = v_uid then
      v_ok := f.document_id is not null
        or exists (select 1 from public.shared_documents s where s.id = f.shared_document_id
                     and s.visibility = 'published' and s.current_file_id = f.id);
    end if;
    if not v_ok then
      v_ok := public.document_hub_staff_can_access(f.student_user_id);
    end if;
  end if;
  if not v_ok then
    raise exception 'Document not found.' using errcode = 'P0002'; -- same answer for missing and forbidden
  end if;
  perform public.document_hub_log(f.student_user_id, 'file_opened', f.document_id, f.shared_document_id, f.id, '{}'::jsonb);
  return jsonb_build_object('bucket', f.bucket, 'path', f.storage_path, 'file_name', f.file_name, 'mime', f.declared_mime);
end
$fn$;

create or replace function public.document_hub_mark_notifications_read(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_n integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  update public.student_notifications set read_at = now()
    where student_user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end
$fn$;

-- ----------------------------------------------------------------------------
-- PART 6 — Staff functions
-- ----------------------------------------------------------------------------
create or replace function public.document_hub_staff_get(p_student uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if not public.document_hub_staff_can_access(p_student) then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  return public.document_hub_snapshot(p_student, true);
end
$fn$;

-- Review state machine (server-side; any other move is refused):
--   submitted                -> under_review | accepted_for_counselling | replacement_required
--   under_review             -> accepted_for_counselling | replacement_required
--   accepted_for_counselling -> replacement_required
--   replacement_required     -> (only a new student upload, which sets submitted)
create or replace function public.document_hub_staff_review(
  p_document_id uuid, p_file_id uuid, p_to_status text, p_message text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  d public.student_documents;
  v_scan text;
  v_msg text := nullif(trim(coalesce(p_message, '')), '');
begin
  select * into d from public.student_documents where id = p_document_id for update;
  if not found or not public.document_hub_staff_can_access(d.student_user_id) then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  if d.current_file_id is distinct from p_file_id then
    raise exception 'A newer file was uploaded. Reload and review the current version.' using errcode = '40001';
  end if;
  select f.scan_status into v_scan from public.document_files f where f.id = d.current_file_id;
  if v_scan is distinct from 'clean' then
    raise exception 'This file has not passed the security check yet.' using errcode = '55000';
  end if;
  if not (
    (d.status = 'submitted' and p_to_status in ('under_review', 'accepted_for_counselling', 'replacement_required'))
    or (d.status = 'under_review' and p_to_status in ('accepted_for_counselling', 'replacement_required'))
    or (d.status = 'accepted_for_counselling' and p_to_status = 'replacement_required')
  ) then
    raise exception 'That status change is not allowed.' using errcode = '22023';
  end if;
  if p_to_status = 'replacement_required' and (v_msg is null or length(v_msg) < 10 or length(v_msg) > 1000) then
    raise exception 'Explain what the student should change (10–1000 characters).' using errcode = '22023';
  end if;
  if v_msg is not null and length(v_msg) > 1000 then
    raise exception 'The note is too long.' using errcode = '22023';
  end if;

  insert into public.document_reviews (document_id, file_id, from_status, to_status, message, reviewer_user_id, reviewer_role)
    values (d.id, d.current_file_id, d.status, p_to_status, v_msg, auth.uid(), public.document_hub_actor_role());
  update public.student_documents
    set status = p_to_status,
        correction_message = case when p_to_status = 'replacement_required' then v_msg else null end,
        reviewed_by = auth.uid(), reviewed_at = now()
    where id = d.id;
  if p_to_status = 'replacement_required' then
    insert into public.student_notifications (student_user_id, kind, title, body, link, dedupe_key)
      values (d.student_user_id, 'replacement_requested', 'A document needs updating',
        'Your Nextwise counsellor has asked for an updated file. Open your Document Hub to see the note.',
        '/studio/documents?doc=' || d.id::text, 'replacement:' || d.id::text || ':' || d.current_file_id::text)
      on conflict (dedupe_key) do nothing;
  end if;
  perform public.document_hub_log(d.student_user_id, 'reviewed', d.id, null, d.current_file_id,
    jsonb_build_object('from', d.status, 'to', p_to_status));
  return jsonb_build_object('document_id', d.id, 'status', p_to_status);
end
$fn$;

create or replace function public.document_hub_staff_set_requirement(
  p_student uuid, p_document_type text, p_application_id uuid, p_stage text, p_mode text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  if not public.document_hub_staff_can_access(p_student) then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.document_types t where t.key = p_document_type and t.owner = 'student' and t.is_active) then
    raise exception 'Unknown document type.' using errcode = '22023';
  end if;
  if p_application_id is not null and not exists (
      select 1 from public.applications a where a.id = p_application_id and a.student_user_id = p_student) then
    raise exception 'That application belongs to a different student.' using errcode = '22023';
  end if;
  if p_mode not in ('require', 'waive') or p_stage not in ('first_review', 'applications', 'later', 'optional') then
    raise exception 'Invalid requirement.' using errcode = '22023';
  end if;
  insert into public.student_document_requirements (student_user_id, document_type, application_id, stage, mode, note, created_by)
    values (p_student, p_document_type, p_application_id, p_stage, p_mode, nullif(left(trim(coalesce(p_note, '')), 300), ''), auth.uid())
    on conflict (student_user_id, document_type, coalesce(application_id, '00000000-0000-0000-0000-000000000000'::uuid))
    do update set stage = excluded.stage, mode = excluded.mode, note = excluded.note, created_by = excluded.created_by, created_at = now()
    returning id into v_id;
  perform public.document_hub_log(p_student, 'requirement_set', null, null, null,
    jsonb_build_object('type', p_document_type, 'mode', p_mode, 'stage', p_stage));
  return v_id;
end
$fn$;

create or replace function public.document_hub_staff_remove_requirement(p_requirement_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  q public.student_document_requirements;
begin
  select * into q from public.student_document_requirements where id = p_requirement_id;
  if not found or not public.document_hub_staff_can_access(q.student_user_id) then
    raise exception 'Requirement not found.' using errcode = 'P0002';
  end if;
  delete from public.student_document_requirements where id = q.id;
  perform public.document_hub_log(q.student_user_id, 'requirement_removed', null, null, null,
    jsonb_build_object('type', q.document_type, 'mode', q.mode));
end
$fn$;

-- Step 1 of sharing: record the document as a DRAFT and reserve an upload.
-- Nothing is visible to the student until document_hub_staff_publish().
create or replace function public.document_hub_staff_create_share(
  p_student uuid, p_document_type text, p_title text, p_issuer_type text, p_issuer_name text,
  p_university_id uuid, p_application_id uuid, p_programme text, p_offer_type text, p_note text,
  p_file_name text, p_mime text, p_size bigint, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_type public.document_types;
  v_app public.applications;
  v_uni_name text;
  v_share public.shared_documents;
  v_intent public.document_upload_intents;
  v_iid uuid := gen_random_uuid();
begin
  if not public.document_hub_staff_can_access(p_student) then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) not between 8 and 100 then
    raise exception 'Request is missing its key.' using errcode = '22023';
  end if;
  select * into v_share from public.shared_documents where created_by = v_uid and idempotency_key = p_idempotency_key;
  if found then
    select * into v_intent from public.document_upload_intents
      where shared_document_id = v_share.id and status = 'open' and expires_at > now()
      order by created_at desc limit 1;
    return jsonb_build_object('shared_document_id', v_share.id, 'intent_id', v_intent.id,
      'bucket', 'document-quarantine', 'path', v_intent.quarantine_path, 'replayed', true);
  end if;
  if not public.document_hub_uploads_open() then
    raise exception 'Document uploads are not open yet.' using errcode = '55000';
  end if;
  select * into v_type from public.document_types where key = p_document_type and owner = 'staff' and is_active;
  if not found then
    raise exception 'Choose a document type that Nextwise shares.' using errcode = '22023';
  end if;
  perform public.document_hub_check_file(v_type, p_file_name, p_mime, p_size);
  if p_issuer_type not in ('university', 'nextwise', 'other') or length(trim(coalesce(p_issuer_name, ''))) < 2 then
    raise exception 'Record who issued this document.' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_title, ''))) < 3 then
    raise exception 'Give the document a title.' using errcode = '22023';
  end if;
  if p_application_id is not null then
    select * into v_app from public.applications where id = p_application_id and student_user_id = p_student;
    if not found then
      raise exception 'That application belongs to a different student.' using errcode = '22023';
    end if;
    if p_university_id is not null and v_app.university_id is distinct from p_university_id then
      raise exception 'The university does not match the selected application.' using errcode = '22023';
    end if;
  end if;
  if coalesce(p_university_id, v_app.university_id) is not null then
    select u.name into v_uni_name from public.universities u where u.id = coalesce(p_university_id, v_app.university_id);
    if v_uni_name is null then
      raise exception 'Unknown university.' using errcode = '22023';
    end if;
  end if;
  if v_type.category = 'university_admission' and v_uni_name is null then
    raise exception 'Choose the university for an admission document.' using errcode = '22023';
  end if;
  if p_offer_type is not null and v_type.category <> 'university_admission' then
    raise exception 'Offer type applies only to admission documents.' using errcode = '22023';
  end if;
  if p_document_type = 'conditional_offer' and p_offer_type is distinct from 'conditional'
     or p_document_type = 'unconditional_offer' and p_offer_type is distinct from 'unconditional' then
    raise exception 'The offer type does not match the document type.' using errcode = '22023';
  end if;

  insert into public.shared_documents (student_user_id, document_type, title, issuer_type, issuer_name, university_id,
    university_name, programme, application_id, offer_type, note, idempotency_key, created_by)
  values (p_student, p_document_type, trim(p_title), p_issuer_type, trim(p_issuer_name),
    coalesce(p_university_id, v_app.university_id), v_uni_name, nullif(trim(coalesce(p_programme, '')), ''),
    p_application_id, p_offer_type, nullif(trim(coalesce(p_note, '')), ''), p_idempotency_key, v_uid)
  returning * into v_share;
  insert into public.document_upload_intents (id, student_user_id, created_by, purpose, document_type, shared_document_id,
    quarantine_path, file_name, declared_mime, size_bytes, request_key)
  values (v_iid, p_student, v_uid, 'share', p_document_type, v_share.id, v_iid::text || '/' || gen_random_uuid()::text,
    public.document_hub_safe_name(p_file_name), p_mime, p_size, 'share:' || p_idempotency_key)
  returning * into v_intent;
  perform public.document_hub_log(p_student, 'share_drafted', null, v_share.id, null, jsonb_build_object('type', p_document_type));
  return jsonb_build_object('shared_document_id', v_share.id, 'intent_id', v_intent.id,
    'bucket', 'document-quarantine', 'path', v_intent.quarantine_path, 'replayed', false);
end
$fn$;

create or replace function public.document_hub_staff_finalise_share_upload(p_intent_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_student uuid;
  v_file uuid;
begin
  select i.student_user_id into v_student from public.document_upload_intents i
    where i.id = p_intent_id and i.created_by = auth.uid() and i.purpose = 'share';
  if v_student is null or not public.document_hub_staff_can_access(v_student) then
    raise exception 'Upload not found.' using errcode = 'P0002';
  end if;
  v_file := public.document_hub_finalise_intent(p_intent_id, 'share');
  return jsonb_build_object('file_id', v_file);
end
$fn$;

-- Step 2: deliberate publication. The caller must confirm the recipient's id;
-- the current file must be clean. Re-publishing is a no-op (idempotent) and
-- creates no second notification. Applications are never modified.
create or replace function public.document_hub_staff_publish(p_shared_document_id uuid, p_confirm_student uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  s public.shared_documents;
  v_cat text;
begin
  select * into s from public.shared_documents where id = p_shared_document_id for update;
  if not found or not public.document_hub_staff_can_access(s.student_user_id) then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  if p_confirm_student is distinct from s.student_user_id then
    raise exception 'Confirm the student who should receive this document.' using errcode = '22023';
  end if;
  if s.visibility = 'published' then
    return jsonb_build_object('shared_document_id', s.id, 'visibility', 'published', 'replayed', true);
  end if;
  if s.visibility = 'withdrawn' then
    raise exception 'A withdrawn document cannot be published again. Share a new one.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.document_files f where f.id = s.current_file_id and f.scan_status = 'clean') then
    raise exception 'The file has not passed the security check yet.' using errcode = '55000';
  end if;
  update public.shared_documents set visibility = 'published', published_by = auth.uid(), published_at = now() where id = s.id;
  select t.category into v_cat from public.document_types t where t.key = s.document_type;
  insert into public.student_notifications (student_user_id, kind, title, body, link, dedupe_key)
    values (s.student_user_id,
      case when v_cat = 'university_admission' then 'admission_document' else 'document_shared' end,
      'A new document is available',
      case when v_cat = 'university_admission'
        then 'An admission document is now available in your Document Hub.'
        else 'Your Nextwise team has shared an update in your Document Hub.' end,
      '/studio/documents?tab=shared', 'shared:' || s.id::text)
    on conflict (dedupe_key) do nothing;
  perform public.document_hub_log(s.student_user_id, 'published', null, s.id, s.current_file_id, '{}'::jsonb);
  return jsonb_build_object('shared_document_id', s.id, 'visibility', 'published', 'replayed', false);
end
$fn$;

create or replace function public.document_hub_staff_withdraw(p_shared_document_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  s public.shared_documents;
begin
  if not public.is_admin_role(array['super_admin', 'admin']) then
    raise exception 'Only an admin can withdraw a shared document.' using errcode = '42501';
  end if;
  select * into s from public.shared_documents where id = p_shared_document_id for update;
  if not found then
    raise exception 'Document not found.' using errcode = 'P0002';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Give a reason (at least 10 characters).' using errcode = '22023';
  end if;
  update public.shared_documents set visibility = 'withdrawn', withdrawn_by = auth.uid(), withdrawn_at = now(),
    withdrawn_reason = left(trim(p_reason), 500), published_at = coalesce(published_at, now()) where id = s.id;
  update public.document_files set outcome = 'withdrawn' where shared_document_id = s.id and outcome = 'current';
  perform public.document_hub_log(s.student_user_id, 'withdrawn', null, s.id, s.current_file_id, '{}'::jsonb);
end
$fn$;

create or replace function public.document_hub_admin_set_uploads(p_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if not public.is_admin_role(array['super_admin', 'admin']) then
    raise exception 'Only an admin can change this setting.' using errcode = '42501';
  end if;
  update public.document_hub_settings set uploads_enabled = coalesce(p_enabled, false), updated_by = auth.uid(), updated_at = now() where id;
  return jsonb_build_object('uploads_enabled', coalesce(p_enabled, false), 'uploads_open', public.document_hub_uploads_open());
end
$fn$;

-- ----------------------------------------------------------------------------
-- PART 7 — Scanner functions (service role only; the scanner runs outside the
-- web app with its own credentials — scripts/document-hub/scanner.ts)
-- ----------------------------------------------------------------------------
create or replace function public.document_hub_scanner_heartbeat(p_engine text)
returns void
language sql
security definer
set search_path = ''
as $fn$
  update public.document_hub_settings set scanner_engine = left(coalesce(p_engine, 'scanner'), 80), scanner_heartbeat_at = now() where id;
$fn$;

create or replace function public.document_hub_scanner_complete(
  p_file_id uuid, p_result text, p_engine text, p_detail text, p_clean_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  f public.document_files;
  v_prev public.document_files;
begin
  select * into f from public.document_files where id = p_file_id for update;
  if not found or f.scan_status <> 'pending' then
    return; -- unknown or already decided: idempotent
  end if;
  if p_result = 'clean' then
    if p_clean_path is distinct from (f.student_user_id::text || '/' || f.id::text) then
      raise exception 'Unexpected clean path.' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'student-documents' and o.name = p_clean_path) then
      raise exception 'The clean copy is missing.' using errcode = '22023';
    end if;
    update public.document_files set scan_status = 'clean', scan_engine = left(p_engine, 80), scan_detail = left(p_detail, 200),
      scanned_at = now(), bucket = 'student-documents', storage_path = p_clean_path where id = f.id;
    perform public.document_hub_log(f.student_user_id, 'scan_clean', f.document_id, f.shared_document_id, f.id, '{}'::jsonb);
  elsif p_result = 'rejected' then
    update public.document_files set scan_status = 'rejected', outcome = 'rejected', scan_engine = left(p_engine, 80),
      scan_detail = left(p_detail, 200), scanned_at = now() where id = f.id;
    if f.document_id is not null then
      -- Put the previous version back exactly as it was (status and any replacement note).
      select * into v_prev from public.document_files p where p.document_id = f.document_id and p.id <> f.id
        and p.scan_status <> 'rejected' and p.outcome in ('superseded', 'replacement_requested')
        order by p.version desc limit 1;
      if found and f.prev_status is not null then
        update public.document_files set outcome = 'current' where id = v_prev.id;
        update public.student_documents set current_file_id = v_prev.id, status = f.prev_status,
          correction_message = f.prev_message where id = f.document_id and current_file_id = f.id;
      else
        update public.student_documents set current_file_id = null where id = f.document_id and current_file_id = f.id;
      end if;
      insert into public.student_notifications (student_user_id, kind, title, body, link, dedupe_key)
        values (f.student_user_id, 'upload_rejected', 'An upload could not be accepted',
          'One of your files did not pass our security check and was not saved. Please upload it again.',
          '/studio/documents?doc=' || f.document_id::text, 'rejected:' || f.id::text)
        on conflict (dedupe_key) do nothing;
    else
      update public.shared_documents set current_file_id = null where id = f.shared_document_id and current_file_id = f.id;
    end if;
    perform public.document_hub_log(f.student_user_id, 'scan_rejected', f.document_id, f.shared_document_id, f.id, '{}'::jsonb);
  else
    raise exception 'Unknown scan result.' using errcode = '22023';
  end if;
end
$fn$;

-- ----------------------------------------------------------------------------
-- PART 8 — Private storage (spec §16)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('document-quarantine', 'document-quarantine', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png']),
  ('student-documents',   'student-documents',   false, 26214400, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- May the caller create this object? Only at the exact path of their own open,
-- unexpired upload intent.
create or replace function public.document_hub_storage_can_insert(p_bucket text, p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select p_bucket = 'document-quarantine' and auth.uid() is not null and exists (
    select 1 from public.document_upload_intents i
    where i.quarantine_path = p_name and i.created_by = auth.uid()
      and i.status = 'open' and i.expires_at > now());
$fn$;

-- May the caller read (create a signed URL for) this object? Same rule as
-- document_hub_open_file(), checked again by Storage itself.
create or replace function public.document_hub_storage_can_read(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select auth.uid() is not null and exists (
    select 1 from public.document_files f
    where f.bucket = 'student-documents' and f.storage_path = p_name
      and f.scan_status = 'clean' and f.outcome <> 'rejected'
      and (
        (f.student_user_id = auth.uid() and (
          f.document_id is not null
          or exists (select 1 from public.shared_documents s where s.id = f.shared_document_id
                       and s.visibility = 'published' and s.current_file_id = f.id)))
        or public.document_hub_staff_can_access(f.student_user_id)
      ));
$fn$;

drop policy if exists "Document Hub: upload into own reserved quarantine path" on storage.objects;
create policy "Document Hub: upload into own reserved quarantine path"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'document-quarantine' and public.document_hub_storage_can_insert(bucket_id, name));

drop policy if exists "Document Hub: read clean documents the caller may open" on storage.objects;
create policy "Document Hub: read clean documents the caller may open"
  on storage.objects for select to authenticated
  using (bucket_id = 'student-documents' and public.document_hub_storage_can_read(name));

-- ----------------------------------------------------------------------------
-- PART 9 — Function privileges. Supabase grants EXECUTE to anon by default:
-- revoke from everyone, then grant exactly what is needed.
-- ----------------------------------------------------------------------------
do $grants$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'document\_hub\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.sig);
    if r.proname in ('document_hub_get_mine', 'document_hub_create_my_upload', 'document_hub_finalise_my_upload',
        'document_hub_open_file', 'document_hub_mark_notifications_read', 'document_hub_staff_get',
        'document_hub_staff_review', 'document_hub_staff_set_requirement', 'document_hub_staff_remove_requirement',
        'document_hub_staff_create_share', 'document_hub_staff_finalise_share_upload', 'document_hub_staff_publish',
        'document_hub_staff_withdraw', 'document_hub_admin_set_uploads',
        'document_hub_storage_can_insert', 'document_hub_storage_can_read') then
      execute format('grant execute on function %s to authenticated', r.sig);
    elsif r.proname in ('document_hub_scanner_heartbeat', 'document_hub_scanner_complete') then
      execute format('grant execute on function %s to service_role', r.sig);
    end if;
  end loop;
end
$grants$;

-- ----------------------------------------------------------------------------
-- PART 10 — Postconditions
-- ----------------------------------------------------------------------------
do $post$
declare
  r record;
  v_tables text[] := array['document_hub_settings', 'document_types', 'document_requirement_rules',
    'student_document_requirements', 'student_documents', 'shared_documents', 'document_files',
    'document_reviews', 'document_upload_intents', 'document_events', 'student_notifications'];
  t text;
begin
  foreach t in array v_tables loop
    if not (select c.relrowsecurity from pg_class c where c.oid = ('public.' || t)::regclass) then
      raise exception '0027 postcondition: RLS is off on %', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select')
       or has_table_privilege('authenticated', 'public.' || t, 'insert') or has_table_privilege('authenticated', 'public.' || t, 'update')
       or has_table_privilege('authenticated', 'public.' || t, 'delete') then
      raise exception '0027 postcondition: a client role has direct access to %', t;
    end if;
  end loop;
  for r in
    select p.oid::regprocedure as sig, p.prosecdef, p.proconfig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'document\_hub\_%'
  loop
    if has_function_privilege('anon', r.sig, 'execute') then
      raise exception '0027 postcondition: anon can execute %', r.sig;
    end if;
    if r.prosecdef and coalesce(array_to_string(r.proconfig, ','), '') <> 'search_path=""' then
      raise exception '0027 postcondition: % does not pin an empty search_path', r.sig;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.document_hub_scanner_complete(uuid,text,text,text,text)', 'execute')
     or has_function_privilege('authenticated', 'public.document_hub_scanner_heartbeat(text)', 'execute') then
    raise exception '0027 postcondition: scanner functions are callable by signed-in users';
  end if;
  if exists (select 1 from storage.buckets where id in ('document-quarantine', 'student-documents') and public) then
    raise exception '0027 postcondition: a document bucket is public';
  end if;
  if (select count(*) from storage.buckets where id in ('document-quarantine', 'student-documents')) <> 2 then
    raise exception '0027 postcondition: document buckets missing';
  end if;
  if (select uploads_enabled from public.document_hub_settings where id) is null then
    raise exception '0027 postcondition: settings row missing';
  end if;
  if not exists (select 1 from pg_trigger where not tgisinternal and tgname = 'admin_student_meta_guard_cc25') then
    raise exception '0027 postcondition: caseload guard missing';
  end if;
end
$post$;

notify pgrst, 'reload schema';

commit;
