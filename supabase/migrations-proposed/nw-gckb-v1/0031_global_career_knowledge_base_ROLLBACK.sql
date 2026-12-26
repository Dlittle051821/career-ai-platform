-- NW-GCKB-V1 — full rollback of 0031 (destructive for imported data).
-- Prefer the soft rollback first:  select public.unpublish_occupations();  (hides imported careers, keeps everything)
-- This script removes imported careers (and any saves/comparisons of them), the registry tables, the added
-- careers columns, the new families (only if no career uses them) and the functions. Curated careers are untouched.
begin;
delete from public.careers where origin = 'imported';
update public.careers set occupation_id = null where occupation_id is not null;
drop function if exists public.publish_occupations(integer);
drop function if exists public.apply_accepted_occupation_matches();
drop function if exists public.unpublish_occupations(text[]);
drop function if exists public.gckb_can_publish();
drop function if exists public.search_careers(text, text, text, text, integer, integer);
drop function if exists public.career_family_counts();
alter table public.careers drop constraint if exists careers_occupation_fk;
alter table public.careers drop constraint if exists careers_occupation_unique;
alter table public.careers drop constraint if exists careers_imported_not_recommended;
alter table public.careers drop constraint if exists careers_origin_check;
drop index if exists public.careers_search_tsv_idx;
drop index if exists public.careers_origin_title_idx;
alter table public.careers drop column if exists search_tsv;
alter table public.careers drop column if exists search_text;
alter table public.careers drop column if exists profile;
alter table public.careers drop column if exists seo_indexable;
alter table public.careers drop column if exists recommendation_ready;
alter table public.careers drop column if exists occupation_id;
alter table public.careers drop column if exists origin;
drop table if exists public.occupation_match_candidates, public.occupation_titles, public.occupation_codes, public.occupations,
  public.occupation_source_records, public.occupation_import_runs, public.occupation_datasets cascade;
delete from public.career_families f where f.family_key in ('skilled_trades', 'manufacturing_production', 'agriculture_fisheries', 'personal_care_services',
  'protective_services', 'retail_customer_service', 'admin_office', 'transport_driving', 'arts_performance', 'armed_forces')
  and not exists (select 1 from public.careers c where c.family_id = f.id);
commit;
