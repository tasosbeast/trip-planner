-- Runs beside real local data, so checks made as the database owner are limited to these people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000004a', 'a4@example.test'), ('00000000-0000-0000-0000-00000000004b', 'b4@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-00000000004a');
create temp table t as select id from public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR');
grant select on t to authenticated;
select lives_ok($$ insert into public.leave_days (day, portion) values ('2027-05-12', 'full'), ('2027-05-13', 'half') $$, 'you mark leave');
select lives_ok($$ insert into public.leave_allowances (year, days) values (2027, 22.5) $$, 'and set your allowance');
select throws_ok($$ insert into public.leave_allowances (year, days) values (2028, 22.3) $$, '23514', null, 'in whole or half days');
select throws_ok($$ insert into public.leave_days (day, portion) values ('2027-05-14', 'most') $$, '23514', null, 'leave is a full or a half day');
select throws_ok($$ insert into public.leave_days (day) values ('2027-05-12') $$, '23505', null, 'a day counts once');
select throws_ok($$ insert into public.leave_days (user_id, day) values ('00000000-0000-0000-0000-00000000004b', '2027-05-12') $$, '42501', null, 'you cannot mark leave for others');

reset role;
insert into public.trip_members (trip_id, user_id, role) select id, '00000000-0000-0000-0000-00000000004b', 'editor' from t;
select pg_temp.act_as('00000000-0000-0000-0000-00000000004b');
select isnt_empty($$ select id from public.trips $$, 'a companion sees the trip');
select is_empty($$ select day from public.leave_days $$, 'but not your leave');
select is_empty($$ select days from public.leave_allowances $$, 'nor your allowance');
select is_empty($$ update public.leave_days set portion = 'half' returning day $$, 'and cannot change it');
select is_empty($$ delete from public.leave_days returning day $$, 'or remove it');

select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select day from public.leave_days $$, '42501', null, 'a visitor sees nothing');

reset role;
select * from finish();
rollback;
