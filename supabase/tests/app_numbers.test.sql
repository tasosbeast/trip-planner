begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data, created_at) values ('00000000-0000-0000-0000-00000000009a', 'runs9@example.test', '{"display_name": "Runs"}', now());
insert into private.app_owners (user_id) values ('00000000-0000-0000-0000-00000000009a');
select pg_temp.act_as('00000000-0000-0000-0000-00000000009a');
-- Whoever else is in this database counts too, so only the difference is looked at.
create temp table before as select * from public.app_numbers();
create function pg_temp.added() returns table (step text, people int, recent int) language sql as $$
  select a.step, a.people - coalesce(b.people, 0), a.recent - coalesce(b.recent, 0) from public.app_numbers() a left join before b using (step)
$$;
select public.create_trip('Mine', '2027-05-12', '2027-05-15', 'EUR');
select is((select coalesce(sum(people), 0)::int from pg_temp.added()), 0, 'who runs the app is not counted');

reset role;
-- Busy joined a month ago and came back. Quiet joined now and did nothing.
insert into auth.users (id, email, raw_user_meta_data, created_at, last_sign_in_at) values
  ('00000000-0000-0000-0000-00000000009b', 'busy9@example.test', '{"display_name": "Busy"}', now() - interval '30 days', now() - interval '30 days'),
  ('00000000-0000-0000-0000-00000000009c', 'quiet9@example.test', '{"display_name": "Quiet"}', now(), now());
insert into auth.sessions (id, user_id, created_at, refreshed_at) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000009b', now() - interval '30 days', (now() - interval '2 days') at time zone 'UTC');
select pg_temp.act_as('00000000-0000-0000-0000-00000000009b');
create temp table t as select (public.create_trip('Busy', '2027-05-12', '2027-05-15', 'EUR')).id as id;
insert into public.items (trip_id, title, type) select id, 'Stop', 'sight' from t, generate_series(1, 5);
insert into public.packing_items (trip_id, title) select id, 'Tent' from t;

select pg_temp.act_as('00000000-0000-0000-0000-00000000009a');
select set_eq('select * from pg_temp.added()',
  $$ values ('joined'::text, 2, 1), ('trip', 1, 0), ('stops', 1, 0), ('back', 1, 0), ('bookings', 0, 0), ('budget', 0, 0), ('packing', 1, 0), ('together', 0, 0), ('feedback', 0, 0) $$,
  'each step counts people, and those who joined this week');
select is((select count(*)::int from public.app_numbers()), 9, 'every step is there');

select pg_temp.act_as('00000000-0000-0000-0000-00000000009b');
delete from public.items where id = (select i.id from public.items i join t on t.id = i.trip_id limit 1);
select throws_ok('select * from public.app_numbers()', '42501', null, 'anyone else sees nothing');
select pg_temp.act_as('00000000-0000-0000-0000-00000000009a');
select is((select people from pg_temp.added() where step = 'stops'), 0, 'four stops are not five');

reset role;
select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok('select * from public.app_numbers()', '42501', null, 'nor does a visitor');
reset role;
select is(pg_get_function_result('public.app_numbers()'::regprocedure), 'TABLE(step text, people integer, recent integer)', 'nothing but counts comes out');
select * from finish();
rollback;
