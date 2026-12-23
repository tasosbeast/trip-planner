begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000005a', 'a5@example.test'), ('00000000-0000-0000-0000-00000000005b', 'b5@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-00000000005a');
create temp table t as select id from public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR');
select is((select places || journeys from public.trip_overview()), '[]'::jsonb, 'an empty trip has no places');
insert into public.items (trip_id, type, title, day_index, position, lat, lng)
  select id, 'sight', v.title, v.day, v.pos, 38.71, v.lng from t, (values ('Castle', 0, 1, -9.133), ('Square', 0, 2, -9.137), ('Idea', null, 1, 100.5)) v (title, day, pos, lng);
insert into public.bookings (trip_id, kind, title, start_date, end_date, from_lat, from_lng, to_lat, to_lng)
  select id, 'flight', 'A3 1', '2027-05-12', '2027-05-12', 37.94, 23.94, 38.77, -9.13 from t;
select results_eq($$ select stops, flights from public.trip_overview() $$, $$ values (2, 1) $$, 'stops and flights are counted, ideas are not');
select results_eq($$ select places, journeys from public.trip_overview() $$, $$ values ('[[-9.1, 38.7]]'::jsonb, '[[23.9, 37.9, -9.1, 38.8]]'::jsonb) $$, 'near places are one point');

select pg_temp.act_as('00000000-0000-0000-0000-00000000005b');
select is_empty($$ select * from public.trip_overview() $$, 'others see nothing of it');
select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select * from public.trip_overview() $$, '42501', null, 'a visitor cannot ask');
reset role;
select * from finish();
rollback;
