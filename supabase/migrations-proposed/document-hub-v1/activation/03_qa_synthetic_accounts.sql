-- QA ONLY (ynwzijulzksmrcwdhudv). NEVER run on production. Gives the synthetic QA accounts their roles and data.
-- First create the six accounts. Hosted Supabase Auth rejects example.test and rate-limits sign-up mail, so on QA
-- they were created directly (18 Dec 2026): compute a bcrypt hash of a random password LOCALLY (never put the
-- password in SQL), then insert into auth.users (email_confirmed_at = now(), encrypted_password = '<bcrypt hash>',
-- raw_app_meta_data = '{"provider":"email","providers":["email"]}') and a matching auth.identities row (provider 'email').
-- Accounts (fictional):
--   qa-dh-student-a@nextwise.test, qa-dh-student-b@nextwise.test, qa-dh-counsellor-c@nextwise.test,
--   qa-dh-counsellor-d@nextwise.test, qa-dh-admin-x@nextwise.test, qa-dh-finance-f@nextwise.test
-- Then run this whole file once. It refuses to run on a project holding accounts outside @nextwise.test / @example.test.
do $$
begin
  if exists (select 1 from auth.users where email not like '%@nextwise.test' and email not like '%@example.test') and coalesce(current_setting('nextwise.qa_confirm', true), '') <> 'QA-ONLY-SYNTHETIC' then
    raise exception 'Refusing: this project has non-test accounts. If this really is QA, run: select set_config(''nextwise.qa_confirm'',''QA-ONLY-SYNTHETIC'',false); then re-run.';
  end if;
end $$;
with u as (select email, id from auth.users where email like 'qa-dh-%@nextwise.test')
insert into public.admin_roles (user_id, role)
select id, r from u join (values ('qa-dh-counsellor-c@nextwise.test','counsellor'),('qa-dh-counsellor-d@nextwise.test','counsellor'),('qa-dh-admin-x@nextwise.test','admin'),('qa-dh-finance-f@nextwise.test','finance')) v(e, r) on v.e = u.email
on conflict (user_id) do update set role = excluded.role;
insert into public.counsellors (user_id, display_name, is_active)
select id, initcap(split_part(split_part(email,'@',1),'-',3) || ' ' || upper(split_part(split_part(email,'@',1),'-',4))) || ' (QA)', true from auth.users where email in ('qa-dh-counsellor-c@nextwise.test','qa-dh-counsellor-d@nextwise.test')
on conflict (user_id) do update set is_active = true;
insert into public.admin_student_meta (student_user_id, status, assigned_counsellor_id)
select (select id from auth.users where email='qa-dh-student-a@nextwise.test'), 'active', (select c.id from counsellors c join auth.users u on u.id=c.user_id where u.email='qa-dh-counsellor-c@nextwise.test')
on conflict (student_user_id) do update set assigned_counsellor_id = excluded.assigned_counsellor_id;
update public.student_profiles set current_status='undergraduate', profile_status='in_progress' where user_id = (select id from auth.users where email='qa-dh-student-a@nextwise.test');
insert into public.student_education (user_id, education_level, status, institution_name)
select id, l, s, 'QA Demo School' from auth.users, (values ('class_10','completed'),('class_12','completed'),('bachelors','ongoing')) v(l, s)
where email='qa-dh-student-a@nextwise.test' and not exists (select 1 from student_education e where e.user_id = auth.users.id);
insert into public.student_study_preferences (user_id, study_abroad, preferred_study_destinations)
select id, 'yes', '{Germany}' from auth.users where email='qa-dh-student-a@nextwise.test'
on conflict (user_id) do update set study_abroad = 'yes', preferred_study_destinations = '{Germany}';
insert into public.universities (name, slug, country) values ('QA Demo Technical University (fictional)','qa-demo-technical-university','Germany') on conflict (slug) do nothing;
insert into public.courses (university_id, name, slug, education_level)
select id, 'MSc Data Science (QA)', 'qa-msc-data-science', 'postgraduate' from universities where slug='qa-demo-technical-university' on conflict (university_id, slug) do nothing;
insert into public.applications (student_user_id, university_id, course_id, stage, assigned_counsellor_id)
select (select id from auth.users where email='qa-dh-student-a@nextwise.test'), u.id, c.id, 'preparing',
       (select c2.id from counsellors c2 join auth.users x on x.id=c2.user_id where x.email='qa-dh-counsellor-c@nextwise.test')
from universities u join courses c on c.university_id = u.id
where u.slug='qa-demo-technical-university' and not exists (select 1 from applications a where a.student_user_id = (select id from auth.users where email='qa-dh-student-a@nextwise.test'));
select email, (select role from admin_roles r where r.user_id = u.id) role from auth.users u where email like 'qa-dh-%@nextwise.test' order by 1;
