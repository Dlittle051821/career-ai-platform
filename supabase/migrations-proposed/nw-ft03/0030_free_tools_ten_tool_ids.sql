-- NW-FT03 — 0030: allow drafts for the two new Free Tools.
--
-- Requires 0028 (free_tool_drafts). Idempotent: re-running leaves the same
-- constraint. No data is changed; every existing row already satisfies the
-- wider list. RLS, policies and triggers are untouched.
begin;

do $$
begin
  if to_regclass('public.free_tool_drafts') is null then
    raise exception '0030 needs 0028 (public.free_tool_drafts) to be applied first';
  end if;
end $$;

alter table public.free_tool_drafts drop constraint if exists free_tool_drafts_tool_check;
alter table public.free_tool_drafts add constraint free_tool_drafts_tool_check check (tool_id in (
  'country-cv-studio', 'study-cost-calculator', 'application-checklist-generator', 'academic-profile-builder',
  'sop-motivation-letter-studio', 'scholarship-explorer', 'university-eligibility-pre-check', 'career-reality-check',
  'study-loan-calculator', 'international-grade-converter'));

-- postcondition
do $$
declare def text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conname = 'free_tool_drafts_tool_check' and conrelid = 'public.free_tool_drafts'::regclass;
  if def is null or position('international-grade-converter' in def) = 0 or position('study-loan-calculator' in def) = 0 then
    raise exception '0030 postcondition failed: %', def;
  end if;
end $$;

commit;
