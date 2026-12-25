begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
delete from public.feedback;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000006a', 'runs6@example.test', '{"display_name": "Runs"}'),
  ('00000000-0000-0000-0000-00000000006b', 'tester6@example.test', '{"display_name": "Tester"}');
insert into private.app_owners (user_id) values ('00000000-0000-0000-0000-00000000006a');
insert into public.feedback (user_id, message, page, device, created_at) values
  ('00000000-0000-0000-0000-00000000006b', 'Older', '/', 'Phone', now() - interval '2 hours'),
  ('00000000-0000-0000-0000-00000000006b', 'Newer', '/', 'Phone', now() - interval '1 hour');

select pg_temp.act_as('00000000-0000-0000-0000-00000000006a');
select is(public.new_feedback_count(), 2, 'who runs the app hears how much is new');
select results_eq($$ select message, name, email, is_new from public.read_feedback() $$,
  $$ values ('Newer'::text, 'Tester'::text, 'tester6@example.test'::text, true), ('Older', 'Tester', 'tester6@example.test', true) $$, 'and reads it, newest first');
select lives_ok($$ select public.mark_feedback_seen(now() - interval '90 minutes') $$, 'it can be marked as seen');
select results_eq($$ select message, is_new from public.read_feedback() $$, $$ values ('Newer'::text, true), ('Older', false) $$, 'up to where it was read');
select public.mark_feedback_seen(now() - interval '1 day');
select is(public.new_feedback_count(), 1, 'what was seen does not become new again');
select public.mark_feedback_seen(now() + interval '1 year');
select is(public.new_feedback_count(), 0, 'all of it can be seen');
select throws_ok($$ select * from private.app_owners $$, '42501', null, 'the list of owners stays closed');

select pg_temp.act_as('00000000-0000-0000-0000-00000000006b');
select is(public.new_feedback_count(), null, 'anyone else hears nothing');
select throws_ok($$ select * from public.read_feedback() $$, '42501', null, 'and reads nothing, not even their own');
select throws_ok($$ insert into private.app_owners (user_id) values ('00000000-0000-0000-0000-00000000006b') $$, '42501', null, 'nobody makes themselves the owner');
select throws_ok($$ select message from public.feedback $$, '42501', null, 'the table stays closed');

reset role;
select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select * from public.read_feedback() $$, '42501', null, 'a visitor reads nothing');
select throws_ok($$ select public.new_feedback_count() $$, '42501', null, 'and hears nothing');
select throws_ok($$ select public.mark_feedback_seen(now()) $$, '42501', null, 'and marks nothing');
reset role;
select * from finish();
rollback;
