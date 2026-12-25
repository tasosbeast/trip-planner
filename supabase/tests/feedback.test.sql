begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000005a', 'tester5@example.test', '{"display_name": "Tester"}'),
  ('00000000-0000-0000-0000-00000000005b', 'other5@example.test', '{"display_name": "Other"}');

select pg_temp.act_as('00000000-0000-0000-0000-00000000005a');
select lives_ok($$ insert into public.feedback (message, page, device) values ('The map is slow', '/', 'Phone') $$, 'someone with an account sends feedback');
select throws_ok($$ insert into public.feedback (message, page, device) values ('  ', '/', 'Phone') $$, '23514', null, 'it says something');
select throws_ok($$ insert into public.feedback (message, page, device) values (repeat('a', 2001), '/', 'Phone') $$, '23514', null, 'and not too much');
select throws_ok($$ insert into public.feedback (user_id, message, page, device) values ('00000000-0000-0000-0000-00000000005b', 'Hi', '/', 'Phone') $$, '42501', null, 'nobody writes as someone else');
select throws_ok($$ select message from public.feedback $$, '42501', null, 'nobody reads it from the app');
insert into public.feedback (message, page, device) select 'More', '/', 'Phone' from generate_series(1, 19);
select throws_ok($$ insert into public.feedback (message, page, device) values ('Again', '/', 'Phone') $$, '42501', null, 'twenty a day is enough');

select pg_temp.act_as('00000000-0000-0000-0000-00000000005b');
select lives_ok($$ insert into public.feedback (message, page, device) values ('Nice', '/', 'Phone') $$, 'which does not hold back others');
reset role;
select is((select user_id from public.feedback where message = 'The map is slow'), '00000000-0000-0000-0000-00000000005a'::uuid, 'it is known who wrote');
delete from auth.users where id = '00000000-0000-0000-0000-00000000005a';
select is_empty($$ select id from public.feedback where user_id = '00000000-0000-0000-0000-00000000005a' $$, 'and it goes with the account');

select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ insert into public.feedback (message, page, device) values ('Spam', '/', 'Phone') $$, '42501', null, 'a visitor sends nothing');
reset role;
select * from finish();
rollback;
