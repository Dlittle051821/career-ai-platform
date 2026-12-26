-- NW-FT03 — rollback of 0030. Refuses while drafts of the two new tools exist
-- (delete or export them first), then restores the eight-tool list from 0028.
begin;
do $$
begin
  if exists (select 1 from public.free_tool_drafts where tool_id in ('study-loan-calculator', 'international-grade-converter')) then
    raise exception 'Drafts of the new tools exist; refusing to narrow the constraint';
  end if;
end $$;
alter table public.free_tool_drafts drop constraint if exists free_tool_drafts_tool_check;
alter table public.free_tool_drafts add constraint free_tool_drafts_tool_check check (tool_id in (
  'country-cv-studio', 'study-cost-calculator', 'application-checklist-generator', 'academic-profile-builder',
  'sop-motivation-letter-studio', 'scholarship-explorer', 'university-eligibility-pre-check', 'career-reality-check'));
commit;
