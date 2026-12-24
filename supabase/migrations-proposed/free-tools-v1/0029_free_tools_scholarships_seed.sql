-- 0029_free_tools_scholarships_seed.sql
-- Nextwise Free Tools V1 — reviewed seed for the Scholarship Explorer.
--
-- Generated from SCHOLARSHIP_SEED in src/lib/free-tools/scholarships.ts
-- (one source of truth; regenerate rather than hand-edit). Every record was
-- checked on 24 December 2026 against its official page (source_url). Only
-- what the page states is stored: where no amount or date is published the
-- column is null and the Explorer sends the student to the official page.
--
-- Requires 0028_free_tools_v1. Idempotent: existing slugs are left untouched
-- (on conflict do nothing), so re-running never overwrites a record an admin
-- has since updated.

begin;

do $$
begin
  if to_regclass('public.free_tool_scholarships') is null then
    raise exception '0029 requires 0028_free_tools_v1 (public.free_tool_scholarships is missing)';
  end if;
end $$;

insert into public.free_tool_scholarships (slug, name, provider, destination_country, degree_levels, fields, nationality_eligibility, open_to_indian_nationals, funding_type, funding_details, funding_currency, application_period, opens_on, closes_on, language_requirements, restrictions, official_url, source_url, last_verified_at, verified_by, status)
values
  ('deutschlandstipendium', 'Deutschlandstipendium', 'Federal Government of Germany and private sponsors, through each university', 'DE', array['bachelor', 'master']::text[], '{}'::text[], 'Students of all nationalities at participating German universities. Doctoral candidates and students at federal universities cannot apply.', 'yes', 'stipend', '€300 per month, for at least two semesters and at most until the end of the standard period of study.', 'EUR', 'Set by each university — check your university''s Deutschlandstipendium page.', null, null, null, 'Not combinable with other merit-based funding of €30 or more per month.', 'https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=10000207', 'https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=10000207', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('nl-scholarship', 'NL Scholarship (formerly Holland Scholarship)', 'Dutch Ministry of Education, Culture and Science and participating Dutch institutions', 'NL', array['bachelor', 'master']::text[], '{}'::text[], 'Non-EEA nationals applying to a full-time bachelor''s or master''s at a participating Dutch institution.', 'yes', 'one_off', '€5,000, paid in the first year of study. Not a full-tuition scholarship.', 'EUR', 'The 2027–2028 application period is open; each participating institution sets its own deadline.', null, null, null, 'Awarded once. Participating institutions change each year.', 'https://studyinnl.org/finances/nl-scholarship', 'https://studyinnl.org/finances/nl-scholarship', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('government-of-ireland-ies', 'Government of Ireland International Education Scholarships (GOI-IES)', 'Higher Education Authority (HEA), Ireland', 'IE', array['master', 'phd']::text[], '{}'::text[], 'Applicants whose domicile of origin is outside the EU/EEA, Switzerland and the United Kingdom, with an offer from an eligible Irish institution.', 'yes', 'stipend', 'A €10,000 stipend for one year of full-time study at NFQ level 9 or 10. Participating institutions state that a full tuition fee waiver is included.', 'EUR', 'The HEA has not yet published the 2027 call.', null, null, null, 'One year only. Around 60 awards a year.', 'https://hea.ie/goi-ies/', 'https://hea.ie/policy/internationalisation/goi-ies/', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('france-excellence-eiffel', 'France Excellence Eiffel Scholarship Programme', 'French Ministry for Europe and Foreign Affairs, managed by Campus France', 'FR', array['master', 'phd']::text[], '{}'::text[], 'International students; applications are submitted only by French higher education institutions. Dual French citizens are not eligible.', 'yes', 'stipend', 'Monthly allowance plus direct services (international travel, insurance, accommodation search). Campus France pages state €1,200 a month at master''s level and €2,100 at doctoral level. Tuition is not covered.', 'EUR', 'Institutions submit applications to Campus France by 6 January 2027. Your institution''s own deadline is earlier.', null, '2027-01-06'::date, null, 'Apply through a French institution, not to Campus France directly. Students already studying in France are not eligible.', 'https://www.campusfrance.org/en/the-france-excellence-eiffel-scholarship-program', 'https://www.philippines.campusfrance.org/node/240', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('charpak-masters', 'France Excellence Charpak Master Scholarship', 'Embassy of France in India / Campus France India', 'FR', array['master']::text[], '{}'::text[], 'Indian citizens or OCI card holders, aged 30 or under, studying or graduated at an Indian institution, for a full-time master''s in France.', 'yes', 'stipend', '€860 monthly living allowance, visa and Campus France fee waiver, student social security and health insurance, priority access to CROUS residences. Travel is not covered.', 'EUR', 'The next call has not been published on the Campus France India page.', null, null, null, 'Not for PhD students or research stays.', 'https://inde.campusfrance.org/node/88', 'https://inde.campusfrance.org/node/88', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('si-scholarship-global-professionals', 'SI Scholarship for Global Professionals', 'Swedish Institute', 'SE', array['master']::text[], '{}'::text[], 'Citizens of the countries on the Swedish Institute''s list (34 countries for 2027/2028), with work and leadership experience, applying to an eligible master''s programme.', 'check', 'full', 'Fully funded master''s studies, as described by the Swedish Institute. See the official page for the current amounts.', 'SEK', 'Apply to an eligible programme at universityadmissions.se first, then to the Swedish Institute. See si.se for the 2027/2028 dates.', null, null, null, 'Only programmes on the Swedish Institute''s list qualify. You must be liable to pay tuition fees.', 'https://si.se/en/apply/scholarships/swedish-institute-scholarships-for-global-professionals/', 'https://si.se/en/apply/scholarships/swedish-institute-scholarships-for-global-professionals/', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('danish-government-scholarships', 'Danish Government Scholarships for non-EU/EEA students', 'Danish state, awarded by each Danish university', 'DK', array['master']::text[], '{}'::text[], 'Highly qualified full-degree students from outside the EU/EEA and Switzerland who pay tuition fees.', 'yes', 'tuition_waiver', 'A full or partial tuition fee waiver, sometimes with a grant towards living costs. The amount and number of awards are set by each university.', 'DKK', 'Set by each university, usually with the programme application.', null, null, null, 'Only some programmes offer them; each university decides.', 'https://studyindenmark.dk/study-options/scholarships', 'https://studyindenmark.dk/study-options/scholarships', '2026-12-24'::date, 'Nextwise content review', 'published'),
  ('erasmus-mundus-joint-masters', 'Erasmus Mundus Joint Masters scholarships', 'European Union (Erasmus+), awarded by each programme consortium', 'EU', array['master']::text[], '{}'::text[], 'Students of any nationality admitted to an Erasmus Mundus Joint Master''s; each consortium selects its scholarship holders.', 'yes', 'full', 'EU scholarship of €1,400 per month for a maximum of 24 months; consortia also cover participation costs.', 'EUR', 'Each programme sets its own deadline — see the Erasmus Mundus catalogue.', null, null, null, 'You cannot hold an Erasmus Mundus scholarship twice.', 'https://erasmus-plus.ec.europa.eu/node/503', 'https://erasmus-plus.ec.europa.eu/node/503', '2026-12-24'::date, 'Nextwise content review', 'published')
on conflict (slug) do nothing;

do $$
declare n int;
begin
  select count(*) into n from public.free_tool_scholarships where status = 'published';
  if n < 8 then
    raise exception '0029 postcondition failed: expected at least 8 published scholarships, found %', n;
  end if;
end $$;

commit;
