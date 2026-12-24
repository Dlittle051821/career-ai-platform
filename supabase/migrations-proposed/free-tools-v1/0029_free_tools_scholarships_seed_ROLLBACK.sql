-- 0029 rollback: removes only the seeded records, by slug.
begin;
delete from public.free_tool_scholarships where slug in ('deutschlandstipendium', 'nl-scholarship', 'government-of-ireland-ies', 'france-excellence-eiffel', 'charpak-masters', 'si-scholarship-global-professionals', 'danish-government-scholarships', 'erasmus-mundus-joint-masters');
commit;
