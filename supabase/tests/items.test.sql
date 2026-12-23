-- Runs beside real local data, so checks made as the database owner are limited to these people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
-- Titles in order, e.g. '0:A,B 1:C ideas:D'
create function pg_temp.layout() returns text language sql as $$
  select string_agg(coalesce(day_index::text, 'ideas') || ':' || titles, ' ' order by day_index nulls last)
  from (select day_index, string_agg(title, ',' order by position) as titles from public.items group by day_index) d;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000001a', 'items-owner@example.test'),
  ('00000000-0000-0000-0000-00000000001b', 'items-outsider@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-00000000001a');
select set_config('test.trip', (public.create_trip('Test', '2027-05-10', '2027-05-12', 'EUR')).id::text, true);
create function pg_temp.trip() returns uuid language sql as $$ select current_setting('test.trip')::uuid $$;

select lives_ok($$ insert into public.items (id, trip_id, type, title, day_index) values
  ('00000000-0000-0000-0000-0000000000a1', pg_temp.trip(), 'sight', 'A', 0),
  ('00000000-0000-0000-0000-0000000000a2', pg_temp.trip(), 'sight', 'B', 0),
  ('00000000-0000-0000-0000-0000000000a3', pg_temp.trip(), 'food', 'C', 0),
  ('00000000-0000-0000-0000-0000000000a4', pg_temp.trip(), 'food', 'D', 2),
  ('00000000-0000-0000-0000-0000000000a5', pg_temp.trip(), 'other', 'E', null) $$, 'a member adds stops');
select is(pg_temp.layout(), '0:A,B,C 2:D ideas:E', 'new stops go to the end of their day');

select public.move_item('00000000-0000-0000-0000-0000000000a3', 0, '00000000-0000-0000-0000-0000000000a1');
select is(pg_temp.layout(), '0:C,A,B 2:D ideas:E', 'a stop moves earlier in its day');
select public.move_item('00000000-0000-0000-0000-0000000000a1', 2, '00000000-0000-0000-0000-0000000000a4');
select is(pg_temp.layout(), '0:C,B 2:A,D ideas:E', 'a stop moves before another on a different day');
select public.move_item('00000000-0000-0000-0000-0000000000a2', null, null);
select is(pg_temp.layout(), '0:C 2:A,D ideas:E,B', 'a stop moves to the end of Ideas');
select results_eq($$ select position from public.items where day_index = 2 order by position $$, array[0, 1], 'positions stay consecutive');

select throws_ok($$ select public.move_item('00000000-0000-0000-0000-0000000000a1', 3, null) $$, '23514', null, 'a day outside the trip is refused');
select throws_ok($$ insert into public.items (trip_id, type, title, day_index) values (pg_temp.trip(), 'sight', 'X', 3) $$, '23514', null, 'a new stop cannot be outside the trip');
select throws_ok($$ update public.items set link = 'javascript:alert(1)' $$, '23514', null, 'only web links are accepted');
select throws_ok($$ update public.items set lat = 38.7 where title = 'E' $$, '23514', null, 'a location needs both coordinates');
select throws_ok($$ update public.items set planned_cost = -1 $$, '23514', null, 'a cost cannot be negative');
select throws_ok($$ update public.items set day_index = 1 $$, '42501', null, 'days change only through move_item');

update public.trips set end_date = '2027-05-11' where id = pg_temp.trip();
select is(pg_temp.layout(), '0:C ideas:E,B,A,D', 'shortening a trip keeps its stops, in Ideas');
update public.trips set start_date = '2027-06-01', end_date = '2027-06-02' where id = pg_temp.trip();
select is(pg_temp.layout(), '0:C ideas:E,B,A,D', 'moving a trip keeps the plan as it was');

select pg_temp.act_as('00000000-0000-0000-0000-00000000001b');
select is_empty($$ select id from public.items $$, 'an outsider sees no stops');
select throws_ok($$ insert into public.items (trip_id, type, title) values (pg_temp.trip(), 'sight', 'X') $$, '42501', null, 'an outsider cannot add stops');
select throws_ok($$ select public.move_item('00000000-0000-0000-0000-0000000000a1', 0, null) $$, 'P0002', null, 'an outsider cannot move stops');
select is_empty($$ delete from public.items returning id $$, 'an outsider cannot delete stops');

select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select id from public.items $$, '42501', null, 'a visitor cannot read stops');

reset role;
select set_config('request.jwt.claims', '', true);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000003a', 'meals-owner@example.test'),
  ('00000000-0000-0000-0000-00000000003b', 'meals-outsider@example.test');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000003a","role":"authenticated"}', true), set_config('role', 'authenticated', true);
select set_config('test.meals_trip', (public.create_trip('Meals', '2027-05-10', '2027-05-12', 'EUR')).id::text, true);
select lives_ok($$ insert into public.skipped_meals values (current_setting('test.meals_trip')::uuid, 0, 'lunch') $$, 'a member skips a meal');
select throws_ok($$ insert into public.skipped_meals values (current_setting('test.meals_trip')::uuid, 0, 'tea') $$, '23514', null, 'only lunch and dinner are meals');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000003b","role":"authenticated"}', true);
select is_empty($$ select meal from public.skipped_meals $$, 'an outsider sees no skipped meals');
select throws_ok($$ insert into public.skipped_meals values (current_setting('test.meals_trip')::uuid, 1, 'lunch') $$, '42501', null, 'an outsider cannot skip meals');
reset role;

select * from finish();
rollback;
