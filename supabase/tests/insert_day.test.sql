begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.trip() returns uuid language sql as $$ select current_setting('test.trip')::uuid $$;
-- Dates, stops by day and skipped meals, e.g. '05-10 05-12 | 0:A 2:B | 2:lunch'
create function pg_temp.layout() returns text language sql as $$
  select to_char(t.start_date, 'MM-DD') || ' ' || to_char(t.end_date, 'MM-DD') || ' | '
    || (select string_agg(coalesce(i.day_index::text, 'ideas') || ':' || i.title, ' ' order by i.day_index nulls last, i.position) from public.items i where i.trip_id = t.id)
    || ' | ' || coalesce((select string_agg(m.day_index || ':' || m.meal, ' ' order by m.day_index, m.meal) from public.skipped_meals m where m.trip_id = t.id), '')
  from public.trips t where t.id = pg_temp.trip();
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000005a', 'days-owner@example.test'),
  ('00000000-0000-0000-0000-00000000005b', 'days-outsider@example.test');
select pg_temp.act_as('00000000-0000-0000-0000-00000000005a');
select set_config('test.trip', (public.create_trip('Test', '2027-05-10', '2027-05-12', 'EUR')).id::text, true);
insert into public.items (trip_id, type, title, day_index) values
  (pg_temp.trip(), 'sight', 'A', 0), (pg_temp.trip(), 'sight', 'B', 1), (pg_temp.trip(), 'sight', 'C', 2), (pg_temp.trip(), 'sight', 'D', null);
insert into public.skipped_meals (trip_id, day_index, meal) values
  (pg_temp.trip(), 0, 'dinner'), (pg_temp.trip(), 1, 'lunch'), (pg_temp.trip(), 2, 'lunch'), (pg_temp.trip(), 2, 'dinner');

select public.insert_day(pg_temp.trip(), 1);
select is(pg_temp.layout(), '05-10 05-13 | 0:A 2:B 3:C ideas:D | 0:dinner 2:lunch 3:dinner 3:lunch', 'a day in the middle moves the later ones');
select public.remove_empty_day(pg_temp.trip(), 1);
select is(pg_temp.layout(), '05-10 05-12 | 0:A 1:B 2:C ideas:D | 0:dinner 1:lunch 2:dinner 2:lunch', 'and taking it out puts them back');

select public.insert_day(pg_temp.trip(), 0);
select is(pg_temp.layout(), '05-09 05-12 | 1:A 2:B 3:C ideas:D | 1:dinner 2:lunch 3:dinner 3:lunch', 'a day at the start keeps every other date');
select public.remove_empty_day(pg_temp.trip(), 0);
select is(pg_temp.layout(), '05-10 05-12 | 0:A 1:B 2:C ideas:D | 0:dinner 1:lunch 2:dinner 2:lunch', 'and back');

select public.insert_day(pg_temp.trip(), 3);
select is(pg_temp.layout(), '05-10 05-13 | 0:A 1:B 2:C ideas:D | 0:dinner 1:lunch 2:dinner 2:lunch', 'a day at the end moves nothing');
select public.remove_empty_day(pg_temp.trip(), 3);

select throws_ok($$ select public.remove_empty_day(pg_temp.trip(), 1) $$, '23514', null, 'a day with stops is never removed');
select throws_ok($$ select public.insert_day(pg_temp.trip(), 4) $$, '23514', null, 'a day outside the trip is refused');
select throws_ok($$ select public.insert_day(pg_temp.trip(), -1) $$, '23514', null, 'also before it');
select throws_ok($$ select private.shift_days(pg_temp.trip(), 0, 1) $$, '42501', null, 'the inner step cannot be called');

update public.trips set end_date = '2028-05-09' where id = pg_temp.trip();
select throws_ok($$ select public.insert_day(pg_temp.trip(), 1) $$, '23514', null, 'a trip does not grow past a year');

select pg_temp.act_as('00000000-0000-0000-0000-00000000005b');
select throws_ok($$ select public.insert_day(pg_temp.trip(), 1) $$, 'P0002', null, 'an outsider cannot add a day');
select throws_ok($$ select public.remove_empty_day(pg_temp.trip(), 1) $$, 'P0002', null, 'or remove one');
select set_config('role', 'anon', true);
select throws_ok($$ select public.insert_day(pg_temp.trip(), 1) $$, '42501', null, 'nor someone signed out');

select * from finish();
rollback;
