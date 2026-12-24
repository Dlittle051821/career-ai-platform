-- Rollback for 0028_free_tools_v1.sql. Refuses to run once any student has saved work,
-- so nobody's drafts can be dropped by accident. Scholarship records are reference data
-- (re-creatable from 0029 + the review history in admin_audit_log).
begin;
do $$
begin
  if to_regclass('public.free_tool_drafts') is not null and exists (select 1 from public.free_tool_drafts) then
    raise exception 'Refusing to roll back: students have saved Free Tools work. Export it first or switch the tools off instead (NEXTWISE_FREE_TOOLS=none).';
  end if;
end $$;
drop function if exists public.free_tool_scholarship_review(uuid, text, text);
drop table if exists public.free_tool_scholarships;
drop function if exists public.free_tool_scholarships_touch();
drop table if exists public.free_tool_drafts;
drop function if exists public.free_tool_drafts_guard();
commit;
