-- ============================================================================
-- NW-GCKB-V1 — 0031: Global Career Knowledge Base (PROPOSED, NOT APPLIED)
--
-- Additive and backward compatible:
--   * new occupation registry, provenance and staging tables (admin-only,
--     except published occupations and their codes, which are public data);
--   * new nullable / defaulted columns on public.careers — every existing
--     row keeps origin = 'curated', recommendation_ready = true and its
--     content, id, slug and key unchanged;
--   * search_careers() and career_family_counts(): SECURITY INVOKER, so the
--     existing "Public can read approved careers" policy still decides what a
--     visitor sees;
--   * publish_occupations() / unpublish_occupations(): the ONLY path from the
--     registry into public.careers. Admin-gated, never writes a curated row.
--
-- Requires: 0003 (careers), 0004 (is_admin_role, record_admin_audit_log).
-- Rollback: 0031_global_career_knowledge_base_ROLLBACK.sql
-- ============================================================================
begin;

do $$
begin
  if to_regclass('public.careers') is null or to_regprocedure('public.is_admin_role(text[])') is null then
    raise exception '0031 needs public.careers (0003) and public.is_admin_role(text[]) (0004)';
  end if;
end $$;

-- ---------------------------------------------------------------- 1. datasets and import runs
create table if not exists public.occupation_datasets (
  id text primary key,                         -- e.g. 'esco:v1.2.1', 'onet:31.1'
  source text not null check (source in ('esco', 'onet', 'isco08', 'nco2015', 'dkz', 'other')),
  version text not null,
  title text not null,
  licence text not null,
  licence_url text,
  attribution text not null,
  source_url text not null check (source_url ~ '^https://'),
  retrieved_at timestamptz not null,
  record_count integer not null default 0 check (record_count >= 0),
  checksum text,
  created_at timestamptz not null default now()
);

create table if not exists public.occupation_import_runs (
  id uuid primary key default gen_random_uuid(),
  dataset_id text not null references public.occupation_datasets (id) on delete restrict,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'completed', 'failed', 'partial')),
  counts jsonb not null default '{}'::jsonb,
  notes text
);

-- raw staging: one row per source record and dataset version (idempotent on the natural key)
create table if not exists public.occupation_source_records (
  source text not null,
  source_id text not null,
  dataset_id text not null references public.occupation_datasets (id) on delete cascade,
  title text not null,
  payload jsonb not null,
  checksum text not null,
  imported_at timestamptz not null default now(),
  primary key (source, source_id, dataset_id)
);

-- ---------------------------------------------------------------- 2. canonical occupations
create table if not exists public.occupations (
  id uuid primary key,                          -- deterministic (UUID v5 of the ESCO URI), stable across imports
  occupation_key text not null unique check (occupation_key ~ '^[a-z0-9_]{3,90}$'),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,100}$'),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  description text not null,
  kind text not null default 'occupation' check (kind in ('occupation', 'specialisation')),
  parent_occupation_id uuid references public.occupations (id) on delete set null,
  family_key text not null,
  isco_code text check (isco_code is null or isco_code ~ '^[0-9]{1,4}$'),
  esco_uri text unique,
  status text not null default 'staged' check (status in ('staged', 'review', 'ready', 'published', 'rejected', 'held_duplicate', 'linked')),
  recommendation_ready boolean not null default false,
  seo_indexable boolean not null default false,
  career_id uuid unique references public.careers (id) on delete set null,
  profile jsonb not null check (jsonb_typeof(profile) = 'object'),
  completeness jsonb not null default '{}'::jsonb,
  quality jsonb not null default '{}'::jsonb,
  enrichment_status text not null default 'source_only' check (enrichment_status in ('source_only', 'pending', 'enriched', 'rejected')),
  dataset_version text not null,
  verified_at date not null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists occupations_status_idx on public.occupations (status);
create index if not exists occupations_family_idx on public.occupations (family_key);
create index if not exists occupations_isco_idx on public.occupations (isco_code);

-- many-to-many external codes (ESCO, ISCO-08, O*NET-SOC, NCO-2015, DKZ …); no one-to-one assumption
create table if not exists public.occupation_codes (
  occupation_id uuid not null references public.occupations (id) on delete cascade,
  scheme text not null check (scheme in ('esco', 'isco08', 'onet_soc', 'nco2015', 'dkz', 'soc2020_uk', 'noc2021', 'anzsco')),
  code text not null,
  label text,
  match_type text not null default 'exact' check (match_type in ('exact', 'close', 'broad', 'narrow', 'related')),
  source text not null,
  primary key (occupation_id, scheme, code)
);
create index if not exists occupation_codes_lookup_idx on public.occupation_codes (scheme, code);

create table if not exists public.occupation_titles (
  id bigserial primary key,
  occupation_id uuid not null references public.occupations (id) on delete cascade,
  title text not null,
  normalized text not null,
  lang text not null default 'en',
  kind text not null check (kind in ('preferred', 'alternative', 'hidden', 'job_title')),
  source text not null,
  unique (occupation_id, normalized, lang, kind)
);
create index if not exists occupation_titles_normalized_idx on public.occupation_titles (normalized);

-- possible matches with curated careers: never merged automatically when ambiguous
create table if not exists public.occupation_match_candidates (
  occupation_id uuid not null references public.occupations (id) on delete cascade,
  career_id uuid not null references public.careers (id) on delete cascade,
  score numeric(4, 3) not null check (score between 0 and 1),
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  primary key (occupation_id, career_id)
);

-- ---------------------------------------------------------------- 3. careers: additive columns
alter table public.careers add column if not exists origin text not null default 'curated';
alter table public.careers add column if not exists occupation_id uuid;
alter table public.careers add column if not exists recommendation_ready boolean not null default true;
alter table public.careers add column if not exists seo_indexable boolean not null default true;
alter table public.careers add column if not exists profile jsonb;
alter table public.careers add column if not exists search_text text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'careers_origin_check') then
    alter table public.careers add constraint careers_origin_check check (origin in ('curated', 'imported'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'careers_occupation_fk') then
    alter table public.careers add constraint careers_occupation_fk foreign key (occupation_id) references public.occupations (id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'careers_occupation_unique') then
    alter table public.careers add constraint careers_occupation_unique unique (occupation_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'careers_imported_not_recommended') then
    -- an imported career is never scored for personalised recommendations until it has validated mappings
    alter table public.careers add constraint careers_imported_not_recommended check (origin = 'curated' or recommendation_ready = false);
  end if;
end $$;
alter table public.careers add column if not exists search_tsv tsvector
  generated always as (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(short_title, '') || ' ' || coalesce(search_text, ''))) stored;
create index if not exists careers_search_tsv_idx on public.careers using gin (search_tsv);
create index if not exists careers_origin_title_idx on public.careers (is_featured desc, origin, title);

-- ---------------------------------------------------------------- 4. families for the global catalogue (additive)
insert into public.career_families (family_key, name, description, display_order) values
  ('skilled_trades', 'Skilled Trades & Crafts', 'Building, metal, electrical, food and craft trades, often learnt through apprenticeships.', 300),
  ('manufacturing_production', 'Manufacturing & Production', 'Operating machines and plants, assembling and supervising production.', 310),
  ('agriculture_fisheries', 'Agriculture, Forestry & Fisheries', 'Farming, forestry, fishing and aquaculture.', 320),
  ('personal_care_services', 'Personal Care & Services', 'Care, beauty, cleaning and other personal services.', 330),
  ('protective_services', 'Protective & Security Services', 'Fire, police, security and other protective services.', 340),
  ('retail_customer_service', 'Retail & Customer Service', 'Selling, customer service and retail operations.', 350),
  ('admin_office', 'Administration & Office Support', 'Clerical, secretarial and office support work.', 360),
  ('transport_driving', 'Transport & Driving', 'Driving vehicles, operating mobile plant and running transport.', 370),
  ('arts_performance', 'Arts & Performance', 'Visual and performing arts, music, film and dance.', 380),
  ('armed_forces', 'Armed Forces', 'Military officers and other ranks.', 390)
on conflict (family_key) do nothing;

-- ---------------------------------------------------------------- 5. row level security
alter table public.occupation_datasets enable row level security;
alter table public.occupation_import_runs enable row level security;
alter table public.occupation_source_records enable row level security;
alter table public.occupations enable row level security;
alter table public.occupation_codes enable row level security;
alter table public.occupation_titles enable row level security;
alter table public.occupation_match_candidates enable row level security;

drop policy if exists "Admins read occupation datasets" on public.occupation_datasets;
create policy "Admins read occupation datasets" on public.occupation_datasets for select to authenticated using (public.is_admin_role(array['super_admin', 'admin']));
drop policy if exists "Public reads datasets of published occupations" on public.occupation_datasets;
create policy "Public reads datasets of published occupations" on public.occupation_datasets for select to anon, authenticated using (true);
drop policy if exists "Admins read import runs" on public.occupation_import_runs;
create policy "Admins read import runs" on public.occupation_import_runs for select to authenticated using (public.is_admin_role(array['super_admin', 'admin']));
drop policy if exists "Admins read source records" on public.occupation_source_records;
create policy "Admins read source records" on public.occupation_source_records for select to authenticated using (public.is_admin_role(array['super_admin', 'admin']));
drop policy if exists "Admins read occupations" on public.occupations;
create policy "Admins read occupations" on public.occupations for select to authenticated using (public.is_admin_role(array['super_admin', 'admin']));
drop policy if exists "Public reads published occupations" on public.occupations;
create policy "Public reads published occupations" on public.occupations for select to anon, authenticated using (status in ('published', 'linked'));
drop policy if exists "Read codes of visible occupations" on public.occupation_codes;
create policy "Read codes of visible occupations" on public.occupation_codes for select to anon, authenticated
  using (exists (select 1 from public.occupations o where o.id = occupation_id and (o.status in ('published', 'linked') or public.is_admin_role(array['super_admin', 'admin']))));
drop policy if exists "Read titles of visible occupations" on public.occupation_titles;
create policy "Read titles of visible occupations" on public.occupation_titles for select to anon, authenticated
  using (exists (select 1 from public.occupations o where o.id = occupation_id and (o.status in ('published', 'linked') or public.is_admin_role(array['super_admin', 'admin']))));
drop policy if exists "Admins read match candidates" on public.occupation_match_candidates;
create policy "Admins read match candidates" on public.occupation_match_candidates for select to authenticated using (public.is_admin_role(array['super_admin', 'admin']));
drop policy if exists "Admins review match candidates" on public.occupation_match_candidates;
create policy "Admins review match candidates" on public.occupation_match_candidates for update to authenticated
  using (public.is_admin_role(array['super_admin', 'admin'])) with check (public.is_admin_role(array['super_admin', 'admin']));

-- no insert/update/delete policy for anon or authenticated on any other table: writes go through the
-- import pipeline (database owner) and the admin-gated functions below
revoke insert, update, delete on public.occupation_datasets, public.occupation_import_runs, public.occupation_source_records, public.occupations, public.occupation_codes, public.occupation_titles from anon, authenticated;
revoke insert, delete on public.occupation_match_candidates from anon, authenticated;
grant select on public.occupation_datasets, public.occupations, public.occupation_codes, public.occupation_titles to anon, authenticated;
grant select, update (status, reviewed_by, reviewed_at) on public.occupation_match_candidates to authenticated;

-- ---------------------------------------------------------------- 6. search and counts (SECURITY INVOKER: RLS applies)
-- curated careers: their aliases become search metadata (search_text), so a search never needs a per-row alias
-- lookup (which would evaluate the alias table's RLS for every alias). Curated content columns are not touched.
create or replace function public.refresh_curated_search_text(p_career_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.careers c set search_text = (select string_agg(a.alias, ' ' order by a.alias) from public.career_aliases a where a.career_id = c.id)
  where c.id = p_career_id and c.origin = 'curated';
$$;
revoke all on function public.refresh_curated_search_text(uuid) from public;
create or replace function public.career_aliases_search_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.refresh_curated_search_text(coalesce(new.career_id, old.career_id));
  if tg_op = 'UPDATE' and new.career_id is distinct from old.career_id then perform public.refresh_curated_search_text(old.career_id); end if;
  return null;
end $$;
drop trigger if exists career_aliases_search_sync on public.career_aliases;
create trigger career_aliases_search_sync after insert or update or delete on public.career_aliases
  for each row execute function public.career_aliases_search_sync();
update public.careers c set search_text = (select string_agg(a.alias, ' ' order by a.alias) from public.career_aliases a where a.career_id = c.id)
  where c.origin = 'curated';

create or replace function public.search_careers(
  p_query text default null, p_family text default null, p_industry text default null, p_tag text default null,
  p_limit integer default 24, p_offset integer default 0)
returns table (id uuid, career_key text, family_id uuid, title text, short_title text, slug text, summary text, is_featured boolean, origin text, total bigint)
language sql stable security invoker set search_path = public set jit = off as $$
  with params as (
    select nullif(btrim(left(coalesce(p_query, ''), 80)), '') as raw,
           least(greatest(coalesce(p_limit, 24), 1), 60) as lim,
           greatest(coalesce(p_offset, 0), 0) as off
  ),
  q as (
    select raw, lower(raw) as low, lim, off,
      case when raw is null then null else (
        select to_tsquery('simple', string_agg(quote_literal(t) || ':*', ' & '))
        from unnest(regexp_split_to_array(lower(regexp_replace(raw, '[^[:alnum:][:space:]-]', ' ', 'g')), '\s+')) as t
        where t <> ''
      ) end as tsq
    from params
  ),
  matched as (
    select c.id, c.career_key, c.family_id, c.title, c.short_title, c.slug, c.summary, c.is_featured, c.origin,
      case when q.raw is null then 0
           when lower(c.title) = q.low then 3
           -- an exact alias (equality on the indexed normalized_alias; evaluated only for matched rows)
           when exists (select 1 from public.career_aliases a where a.career_id = c.id and a.normalized_alias = q.low) then 2.5
           when lower(c.title) like q.low || '%' then 2
           else coalesce(ts_rank(c.search_tsv, q.tsq), 0) end as rank
    from public.careers c cross join q
    where (p_family is null or c.family_id = (select f.id from public.career_families f where f.family_key = p_family))
      and (p_industry is null or exists (select 1 from public.career_industries ci join public.industries i on i.id = ci.industry_id where ci.career_id = c.id and i.industry_key = p_industry))
      and (p_tag is null or exists (select 1 from public.career_tag_map tm join public.career_tags tg on tg.id = tm.tag_id where tm.career_id = c.id and tg.tag_key = p_tag))
      and (q.raw is null
           or (q.tsq is not null and c.search_tsv @@ q.tsq)
           or c.title ilike '%' || q.raw || '%')
  )
  select m.id, m.career_key, m.family_id, m.title, m.short_title, m.slug, m.summary, m.is_featured, m.origin, count(*) over () as total
  from matched m, q
  order by m.rank desc, m.is_featured desc, (m.origin = 'curated') desc, m.title asc
  limit (select lim from q) offset (select off from q);
$$;
grant execute on function public.search_careers(text, text, text, text, integer, integer) to anon, authenticated;

create or replace function public.career_family_counts()
returns table (family_id uuid, careers bigint)
language sql stable security invoker set search_path = public as $$
  select c.family_id, count(*) from public.careers c group by c.family_id;
$$;
grant execute on function public.career_family_counts() to anon, authenticated;

-- ---------------------------------------------------------------- 7. publication (the only registry → careers path)
-- An admin (via the API), or the database owner running the reviewed import/publish SQL directly. The owner
-- path requires that no API request is in progress (no request.jwt.claims), so a request that merely runs with a
-- SET ROLE inside an owner session — or any PostgREST request (session user 'authenticator') — never qualifies.
create or replace function public.gckb_can_publish() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_role(array['super_admin', 'admin'])
      or (session_user in ('postgres', 'supabase_admin') and coalesce(current_setting('request.jwt.claims', true), '') in ('', '{}'));
$$;
revoke all on function public.gckb_can_publish() from public;
grant execute on function public.gckb_can_publish() to authenticated;

create or replace function public.publish_occupations(p_limit integer default 500)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n_published integer := 0; n_related integer := 0; r record; cid uuid; fam uuid;
begin
  if not public.gckb_can_publish() then raise exception 'not allowed' using errcode = '42501'; end if;
  for r in
    select o.* from public.occupations o
    where o.status = 'ready' and o.career_id is null
    order by o.title limit least(greatest(coalesce(p_limit, 500), 1), 2000)
  loop
    cid := null;
    select id into fam from public.career_families where family_key = r.family_key;
    if fam is null then continue; end if;
    -- a curated career with this key or slug is never touched
    if exists (select 1 from public.careers c where (c.career_key = r.occupation_key or c.slug = r.slug) and c.origin = 'curated') then
      update public.occupations set status = 'held_duplicate', updated_at = now() where id = r.id;
      continue;
    end if;
    insert into public.careers (career_key, family_id, title, slug, summary, what_you_do, typical_environment, typical_entry_level,
      is_active, is_featured, data_quality_status, origin, occupation_id, recommendation_ready, seo_indexable, profile, search_text)
    values (r.occupation_key, fam, r.title, r.slug,
      coalesce(r.profile ->> 'summary', left(r.description, 300)), r.description,
      'Not recorded in the source classifications.',
      coalesce(r.profile #>> '{education,summary}', 'Not recorded in the source classifications.'),
      true, false, 'approved', 'imported', r.id, false, r.seo_indexable, r.profile, r.profile ->> 'searchText')
    on conflict (career_key) do update set
      title = excluded.title, summary = excluded.summary, what_you_do = excluded.what_you_do, typical_entry_level = excluded.typical_entry_level,
      is_active = true, seo_indexable = excluded.seo_indexable, profile = excluded.profile, search_text = excluded.search_text, updated_at = now()
      where public.careers.origin = 'imported'
    returning id into cid;
    if cid is null then
      update public.occupations set status = 'held_duplicate', updated_at = now() where id = r.id;
      continue;
    end if;
    insert into public.career_aliases (career_id, alias, normalized_alias)
      select cid, t.title, t.normalized from public.occupation_titles t
      where t.occupation_id = r.id and t.kind in ('alternative', 'job_title') and t.lang = 'en'
      on conflict (career_id, normalized_alias) do nothing;
    update public.occupations set status = 'published', career_id = cid, published_at = now(), updated_at = now() where id = r.id;
    n_published := n_published + 1;
  end loop;

  -- explainable related careers between published records (from profile.related, never to itself)
  insert into public.career_related (career_id, related_career_id, display_order)
    select o.career_id, o2.career_id, (rel.ord)::int
    from public.occupations o
    cross join lateral jsonb_array_elements(coalesce(o.profile -> 'related', '[]'::jsonb)) with ordinality as rel(item, ord)
    join public.occupations o2 on o2.occupation_key = rel.item ->> 'key'
    where o.career_id is not null and o2.career_id is not null and o.career_id <> o2.career_id and o.status = 'published'
    on conflict do nothing;
  get diagnostics n_related = row_count;

  if to_regprocedure('public.record_admin_audit_log(text,text,text,text,jsonb,jsonb)') is not null and auth.uid() is not null then
    perform public.record_admin_audit_log('gckb_publish', 'occupations', null, 'Published occupations to Career Explorer', null, jsonb_build_object('published', n_published, 'related', n_related));
  end if;
  return jsonb_build_object('published', n_published, 'related_links', n_related);
end $$;
revoke all on function public.publish_occupations(integer) from public;
grant execute on function public.publish_occupations(integer) to authenticated;

-- links accepted matches to curated careers: sets ONLY careers.occupation_id (content untouched)
create or replace function public.apply_accepted_occupation_matches()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0; m record;
begin
  if not public.gckb_can_publish() then raise exception 'not allowed' using errcode = '42501'; end if;
  for m in select mc.occupation_id, mc.career_id from public.occupation_match_candidates mc join public.careers c on c.id = mc.career_id
           where mc.status = 'accepted' and c.origin = 'curated' and c.occupation_id is null
  loop
    if exists (select 1 from public.careers where occupation_id = m.occupation_id) then continue; end if;
    update public.careers set occupation_id = m.occupation_id where id = m.career_id and origin = 'curated';
    update public.occupations set status = 'linked', career_id = m.career_id, updated_at = now() where id = m.occupation_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.apply_accepted_occupation_matches() from public;
grant execute on function public.apply_accepted_occupation_matches() to authenticated;

-- rollback helper: hides imported careers (never curated ones); saved items and comparisons are kept
create or replace function public.unpublish_occupations(p_keys text[] default null)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.gckb_can_publish() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.careers set is_active = false, updated_at = now()
    where origin = 'imported' and (p_keys is null or career_key = any (p_keys));
  get diagnostics n = row_count;
  update public.occupations set status = 'ready', updated_at = now()
    where status = 'published' and career_id in (select id from public.careers where origin = 'imported' and is_active = false);
  return n;
end $$;
revoke all on function public.unpublish_occupations(text[]) from public;
grant execute on function public.unpublish_occupations(text[]) to authenticated;

-- ---------------------------------------------------------------- 8. postconditions
do $$
begin
  if exists (select 1 from public.careers where origin <> 'curated' and occupation_id is null) then
    raise exception '0031 postcondition: imported career without occupation';
  end if;
  if exists (select 1 from public.careers where origin = 'curated' and recommendation_ready = false) then
    raise exception '0031 postcondition: a curated career lost recommendation readiness';
  end if;
  if to_regprocedure('public.search_careers(text,text,text,text,integer,integer)') is null then
    raise exception '0031 postcondition: search_careers missing';
  end if;
end $$;

commit;
