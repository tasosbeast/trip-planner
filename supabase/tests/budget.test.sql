-- Runs beside real local data, so checks made as the database owner are limited to these people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000003a', 'owner3@example.test', '{"display_name": "Owner"}'),
  ('00000000-0000-0000-0000-00000000003b', 'friend3@example.test', '{"display_name": "Friend"}'),
  ('00000000-0000-0000-0000-00000000003c', 'other3@example.test', '{"display_name": "Other"}');

select pg_temp.act_as('00000000-0000-0000-0000-00000000003c');
create temp table other as select id from public.create_trip('Elsewhere', '2027-05-12', '2027-05-15', 'EUR');
select pg_temp.act_as('00000000-0000-0000-0000-00000000003a');
create temp table t as select id from public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR');
grant select on t, other to authenticated, anon;
create function pg_temp.trip() returns uuid language sql as $$ select id from t $$;
reset role;
insert into public.trip_members (trip_id, user_id, role) values (pg_temp.trip(), '00000000-0000-0000-0000-00000000003b', 'editor');

-- Saves 'Dinner' for 1000, paid by the owner, with the given shares.
create function pg_temp.dinner(shares jsonb, trip uuid default null, item uuid default null) returns void language sql as $$
  select public.save_expense('00000000-0000-0000-0000-0000000000e1', coalesce(trip, pg_temp.trip()), ' Dinner ', 'food', 1000, '2027-05-12',
    '00000000-0000-0000-0000-00000000003a', shares, item)
$$;
create function pg_temp.halves() returns jsonb language sql as $$
  select '[{"user":"00000000-0000-0000-0000-00000000003a","share":500},{"user":"00000000-0000-0000-0000-00000000003b","share":500}]'::jsonb
$$;

select pg_temp.act_as('00000000-0000-0000-0000-00000000003b');
insert into public.items (id, trip_id, type, title, day_index) values ('00000000-0000-0000-0000-0000000000d1', pg_temp.trip(), 'food', 'Tavern', 0);
select lives_ok($$ select pg_temp.dinner(pg_temp.halves(), null, '00000000-0000-0000-0000-0000000000d1') $$, 'a friend records what the owner paid');
select results_eq($$ select title, amount from public.expenses $$, $$ values ('Dinner'::text, 1000::bigint) $$, 'the expense is saved');
select is((select sum(share) from public.expense_splits)::int, 1000, 'with shares that add up');
select throws_ok($$ select pg_temp.dinner('[{"user":"00000000-0000-0000-0000-00000000003a","share":999}]') $$, '23514', null, 'shares that do not add up are refused');
select throws_ok($$ select pg_temp.dinner('[]') $$, '23514', null, 'so is an expense for nobody');
select throws_ok($$ select pg_temp.dinner('[{"user":"00000000-0000-0000-0000-00000000003a","share":1500},{"user":"00000000-0000-0000-0000-00000000003b","share":-500}]') $$, '23514', null, 'and a negative share');
set constraints all immediate;
select throws_ok($$ select pg_temp.dinner('[{"user":"00000000-0000-0000-0000-00000000003c","share":1000}]') $$, '23503', null, 'and a share for someone not on the trip');
select is((select count(*) from public.expense_splits)::int, 2, 'a refused change leaves the expense as it was');
select lives_ok($$ select pg_temp.dinner('[{"user":"00000000-0000-0000-0000-00000000003b","share":1000}]', null, '00000000-0000-0000-0000-0000000000d1') $$, 'saving again replaces it');
select results_eq($$ select user_id, share from public.expense_splits $$, $$ values ('00000000-0000-0000-0000-00000000003b'::uuid, 1000::bigint) $$, 'shares included');
select throws_ok($$ insert into public.expense_splits (expense_id, trip_id, user_id, share) values ('00000000-0000-0000-0000-0000000000e1', pg_temp.trip(), '00000000-0000-0000-0000-00000000003a', 5) $$, '42501', null, 'shares cannot be added on their own');
select throws_ok($$ update public.expenses set amount = 5 $$, '42501', null, 'nor the amount changed without them');
select is((select settles from public.expenses), true, 'an expense pays in full unless it says otherwise');
select public.save_expense('00000000-0000-0000-0000-0000000000e1', pg_temp.trip(), 'Dinner', 'food', 1000, '2027-05-12', '00000000-0000-0000-0000-00000000003a',
  '[{"user":"00000000-0000-0000-0000-00000000003b","share":1000}]', '00000000-0000-0000-0000-0000000000d1', settles => false);
select is((select settles from public.expenses), false, 'it can be a part of the cost');
select pg_temp.dinner('[{"user":"00000000-0000-0000-0000-00000000003b","share":1000}]', null, '00000000-0000-0000-0000-0000000000d1');
select is((select settles from public.expenses), false, 'and stays so when an older app saves it again');
select is(has_function_privilege('anon', 'public.save_expense(uuid, uuid, text, text, bigint, date, uuid, jsonb, uuid, uuid, boolean)', 'execute'), false, 'without an account nobody saves one');
delete from public.items;
select results_eq($$ select item_id, amount from public.expenses $$, $$ values (null::uuid, 1000::bigint) $$, 'removing a stop keeps what was paid for it');

select lives_ok($$ insert into public.settlements (trip_id, from_user, to_user, amount, paid_on) values (pg_temp.trip(), '00000000-0000-0000-0000-00000000003b', '00000000-0000-0000-0000-00000000003a', 400, '2027-05-13') $$, 'a payment is recorded');
select throws_ok($$ insert into public.settlements (trip_id, from_user, to_user, amount, paid_on) values (pg_temp.trip(), '00000000-0000-0000-0000-00000000003b', '00000000-0000-0000-0000-00000000003b', 400, '2027-05-13') $$, '23514', null, 'nobody pays themselves');
select throws_ok($$ insert into public.settlements (trip_id, from_user, to_user, amount, paid_on) values (pg_temp.trip(), '00000000-0000-0000-0000-00000000003b', '00000000-0000-0000-0000-00000000003c', 400, '2027-05-13') $$, '23503', null, 'nor someone not on the trip');

-- Outsider
select pg_temp.act_as('00000000-0000-0000-0000-00000000003c');
select is_empty($$ select id from public.expenses $$, 'an outsider sees no expenses');
select is_empty($$ select user_id from public.expense_splits union all select from_user from public.settlements $$, 'nor shares or payments');
select throws_ok($$ select pg_temp.dinner(pg_temp.halves()) $$, 'P0002', null, 'and cannot save one');
select throws_ok($$ select public.save_expense('00000000-0000-0000-0000-0000000000e1', (select id from other), 'Mine', 'food', 5, '2027-05-12', '00000000-0000-0000-0000-00000000003c', '[{"user":"00000000-0000-0000-0000-00000000003c","share":5}]') $$, 'P0002', null, 'nor take one over through their own trip');
select is_empty($$ delete from public.expenses returning id $$, 'nor delete one');

-- Someone who left
select pg_temp.act_as('00000000-0000-0000-0000-00000000003b');
select public.leave_trip(pg_temp.trip());
select is_empty($$ select id from public.expenses $$, 'someone who left sees no expenses');
select pg_temp.act_as('00000000-0000-0000-0000-00000000003a');
select is((select display_name from public.profiles p join public.expense_splits s on s.user_id = p.id), 'Friend', 'but the history still names them');
set constraints all deferred;
select lives_ok($$ delete from public.trips where id = pg_temp.trip() $$, 'a trip with expenses can be deleted');
select lives_ok($$ set constraints all immediate $$, 'and leaves nothing behind');

reset role;
select * from finish();
rollback;
