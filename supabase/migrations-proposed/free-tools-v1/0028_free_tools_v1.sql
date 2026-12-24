-- ============================================================================
-- NEXTWISE-FREE-TOOLS-V1 — migration 0028 (additive only)
--
--   A. free_tool_drafts        a signed-in student's saved Free Tools work
--                              (Save to Studio). Owner-only, no admin read path.
--   B. free_tool_scholarships  the reviewed dataset behind the Scholarship
--                              Explorer: national and government programmes,
--                              each with its official source and the date it
--                              was last checked. Public can read published
--                              rows; only super_admin/admin can write.
--   C. admin review function   mark a scholarship re-checked (audit-logged).
--
-- Not touched: every existing table, policy and grant. In particular the
-- Nextwise Verified university directory (universities, courses, scholarships,
-- course_admission_requirements, course_intakes, course_tuition_fees — see
-- supabase/migrations-proposed/UNI_V3/0001_university_access.sql) stays
-- exactly as it is: the Free Tools never read it.
--
-- Safe to re-run (if not exists / or replace / drop policy if exists).
-- Rollback: 0028_free_tools_v1_ROLLBACK.sql (refuses once students have saved work).
-- ============================================================================

begin;

-- ---------------------------------------------------------------- A. drafts
create table if not exists public.free_tool_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tool_id text not null,
  title text not null,
  payload jsonb not null,
  schema_version smallint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint free_tool_drafts_tool_check check (tool_id in (
    'country-cv-studio', 'study-cost-calculator', 'application-checklist-generator', 'academic-profile-builder',
    'sop-motivation-letter-studio', 'scholarship-explorer', 'university-eligibility-pre-check', 'career-reality-check')),
  constraint free_tool_drafts_title_check check (char_length(btrim(title)) between 1 and 120),
  constraint free_tool_drafts_payload_check check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 262144),
  constraint free_tool_drafts_version_check check (schema_version between 1 and 100)
);

create index if not exists free_tool_drafts_owner_idx on public.free_tool_drafts (user_id, tool_id, updated_at desc);

comment on table public.free_tool_drafts is
  'NEXTWISE-FREE-TOOLS-V1 — work a signed-in student chose to save from a Free Tool (Save to Studio). Owner-only: a student can read, create, change and delete only their own rows. user_id is always set from auth.uid() by the trigger, never trusted from the client, and cannot change. No admin or counsellor read path: these are private working drafts, not authoritative records — nothing here overwrites student_profiles or any other table.';

create or replace function public.free_tool_drafts_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null then
      raise exception 'Sign in to save.' using errcode = '42501';
    end if;
    new.user_id := auth.uid();
    new.created_at := now();
    new.updated_at := now();
    if (select count(*) from public.free_tool_drafts d where d.user_id = auth.uid() and d.tool_id = new.tool_id) >= 25 then
      raise exception 'You can keep up to 25 saved items per tool. Delete one first.' using errcode = '54000';
    end if;
  else
    if new.user_id is distinct from old.user_id or new.tool_id is distinct from old.tool_id or new.created_at is distinct from old.created_at then
      raise exception 'The owner, tool and creation time of a saved item cannot change.' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;
  return new;
end
$$;
revoke all on function public.free_tool_drafts_guard() from public, anon, authenticated;

drop trigger if exists free_tool_drafts_guard on public.free_tool_drafts;
create trigger free_tool_drafts_guard before insert or update on public.free_tool_drafts
  for each row execute function public.free_tool_drafts_guard();

alter table public.free_tool_drafts enable row level security;

drop policy if exists "Owner can read own free tool drafts" on public.free_tool_drafts;
create policy "Owner can read own free tool drafts" on public.free_tool_drafts
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Owner can create own free tool drafts" on public.free_tool_drafts;
create policy "Owner can create own free tool drafts" on public.free_tool_drafts
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Owner can update own free tool drafts" on public.free_tool_drafts;
create policy "Owner can update own free tool drafts" on public.free_tool_drafts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Owner can delete own free tool drafts" on public.free_tool_drafts;
create policy "Owner can delete own free tool drafts" on public.free_tool_drafts
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.free_tool_drafts from anon, authenticated;
grant select, insert, update, delete on public.free_tool_drafts to authenticated;

-- ------------------------------------------------------- B. scholarships
create table if not exists public.free_tool_scholarships (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  provider text not null,
  destination_country text not null,          -- ISO 3166-1 alpha-2, or 'EU' for EU-wide programmes
  degree_levels text[] not null,              -- subset of bachelor, master, phd
  fields text[] not null default '{}',        -- empty = all fields
  nationality_eligibility text not null,      -- as the official page states it
  open_to_indian_nationals text not null,     -- 'yes' | 'no' | 'some' | 'check'
  funding_type text not null,                 -- full | partial | tuition_waiver | stipend | one_off
  funding_details text not null,              -- only what the official page states; never estimated
  funding_currency text,
  application_period text,                    -- as stated (e.g. "Usually October–December"); null if not published
  opens_on date,
  closes_on date,
  language_requirements text,
  restrictions text,
  official_url text not null,
  source_url text not null,
  last_verified_at date not null,
  verified_by text not null,                  -- who checked it (role or initials), shown to admins only
  status text not null default 'draft',       -- draft | published | archived
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint free_tool_scholarships_slug_check check (slug ~ '^[a-z0-9-]{3,80}$'),
  constraint free_tool_scholarships_country_check check (destination_country ~ '^([A-Z]{2}|EU)$'),
  constraint free_tool_scholarships_levels_check check (cardinality(degree_levels) >= 1 and degree_levels <@ array['bachelor', 'master', 'phd']),
  constraint free_tool_scholarships_indian_check check (open_to_indian_nationals in ('yes', 'no', 'some', 'check')),
  constraint free_tool_scholarships_type_check check (funding_type in ('full', 'partial', 'tuition_waiver', 'stipend', 'one_off')),
  constraint free_tool_scholarships_url_check check (official_url ~ '^https://' and source_url ~ '^https://'),
  constraint free_tool_scholarships_dates_check check (opens_on is null or closes_on is null or opens_on <= closes_on),
  constraint free_tool_scholarships_status_check check (status in ('draft', 'published', 'archived')),
  constraint free_tool_scholarships_text_check check (char_length(funding_details) between 3 and 600 and char_length(nationality_eligibility) between 3 and 600)
);

comment on table public.free_tool_scholarships is
  'NEXTWISE-FREE-TOOLS-V1 — the reviewed dataset behind the free Scholarship Explorer: national, government and EU programmes, NOT the Nextwise Verified university directory (public.scholarships stays Verified-only). Every row carries its official source and the date it was last checked; nothing is estimated. Amounts and dates are only what the official page publishes (null when it does not). The Explorer derives open/closed/upcoming from opens_on/closes_on at read time and shows a record as needing re-checking when last_verified_at is older than 120 days.';

alter table public.free_tool_scholarships enable row level security;

drop policy if exists "Public can read published free tool scholarships" on public.free_tool_scholarships;
create policy "Public can read published free tool scholarships" on public.free_tool_scholarships
  for select to anon, authenticated using (status = 'published');
drop policy if exists "Admins can read all free tool scholarships" on public.free_tool_scholarships;
create policy "Admins can read all free tool scholarships" on public.free_tool_scholarships
  for select to authenticated using (public.is_any_admin());
drop policy if exists "super_admin/admin can write free tool scholarships" on public.free_tool_scholarships;
create policy "super_admin/admin can write free tool scholarships" on public.free_tool_scholarships
  for insert to authenticated with check (public.is_admin_role(array['super_admin', 'admin']));
drop policy if exists "super_admin/admin can update free tool scholarships" on public.free_tool_scholarships;
create policy "super_admin/admin can update free tool scholarships" on public.free_tool_scholarships
  for update to authenticated using (public.is_admin_role(array['super_admin', 'admin'])) with check (public.is_admin_role(array['super_admin', 'admin']));

revoke all on public.free_tool_scholarships from anon, authenticated;
grant select on public.free_tool_scholarships to anon, authenticated;
grant insert, update on public.free_tool_scholarships to authenticated;

create or replace function public.free_tool_scholarships_touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.free_tool_scholarships_touch() from public, anon, authenticated;
drop trigger if exists free_tool_scholarships_touch on public.free_tool_scholarships;
create trigger free_tool_scholarships_touch before update on public.free_tool_scholarships
  for each row execute function public.free_tool_scholarships_touch();

-- ------------------------------------------------- C. admin review action
create or replace function public.free_tool_scholarship_review(p_id uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.free_tool_scholarships;
begin
  if not public.is_admin_role(array['super_admin', 'admin']) then
    raise exception 'Only a super_admin or admin can review scholarship records.' using errcode = '42501';
  end if;
  select * into r from public.free_tool_scholarships where id = p_id for update;
  if not found then
    raise exception 'Scholarship record not found.' using errcode = 'P0002';
  end if;
  if p_action = 'rechecked' then
    update public.free_tool_scholarships set last_verified_at = current_date, verified_by = coalesce(public.current_admin_role(), 'admin') where id = p_id;
  elsif p_action = 'publish' then
    update public.free_tool_scholarships set status = 'published' where id = p_id;
  elsif p_action = 'archive' then
    update public.free_tool_scholarships set status = 'archived' where id = p_id;
  else
    raise exception 'Unknown review action.' using errcode = '22023';
  end if;
  perform public.record_admin_audit_log(
    'free_tool_scholarship_' || p_action, 'free_tool_scholarship', p_id::text,
    'Free Tools scholarship "' || r.name || '": ' || p_action,
    jsonb_build_object('status_before', r.status, 'verified_before', r.last_verified_at),
    case when p_note is null then null else jsonb_build_object('note', left(p_note, 300)) end);
end
$$;
revoke all on function public.free_tool_scholarship_review(uuid, text, text) from public, anon;
grant execute on function public.free_tool_scholarship_review(uuid, text, text) to authenticated;

-- ------------------------------------------------------- postconditions
do $post$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.free_tool_drafts'::regclass) then raise exception '0028: RLS off on free_tool_drafts'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.free_tool_scholarships'::regclass) then raise exception '0028: RLS off on free_tool_scholarships'; end if;
  if has_table_privilege('anon', 'public.free_tool_drafts', 'select') then raise exception '0028: anon can read drafts'; end if;
  if has_table_privilege('anon', 'public.free_tool_scholarships', 'insert') or has_table_privilege('anon', 'public.free_tool_scholarships', 'update') then raise exception '0028: anon can write scholarships'; end if;
  if has_function_privilege('anon', 'public.free_tool_scholarship_review(uuid,text,text)', 'execute') then raise exception '0028: anon can run the review function'; end if;
  if has_table_privilege('anon', 'public.scholarships', 'select') then raise notice '0028: note — public.scholarships is readable by anon here (UNI_V3 not applied in this database). The Free Tools do not read it either way.'; end if;
end
$post$;

commit;
