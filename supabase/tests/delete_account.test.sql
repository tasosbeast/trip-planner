begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000008a', 'stays@example.test', '{"display_name": "Stays"}'),
  ('00000000-0000-0000-0000-00000000008b', 'goes@example.test', '{"display_name": "Goes"}');

-- Goes is on a trip of Stays, where they shared a dinner, and on another without money.
select pg_temp.act_as('00000000-0000-0000-0000-00000000008a');
create temp table t as select (public.create_trip('Shared', '2027-05-12', '2027-05-15', 'EUR')).id as shared, (public.create_trip('Quiet', '2027-06-12', '2027-06-15', 'EUR')).id as quiet, null::uuid as own;
create temp table invite as select public.create_invite(shared) as shared, public.create_invite(quiet) as quiet from t;
grant select, update on t to authenticated;
grant select on invite to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000008b');
select public.join_trip((select shared from invite)), public.join_trip((select quiet from invite));
update t set own = (public.create_trip('Own', '2027-07-12', '2027-07-15', 'EUR')).id;
insert into public.leave_days (day) values ('2027-01-04');
insert into public.feedback (message, page, device) values ('Nice', '/', 'x');
insert into public.packing_items (trip_id, title, assigned_to) select shared, 'Tent', '00000000-0000-0000-0000-00000000008b' from t;
reset role;
insert into public.expenses (id, trip_id, title, category, amount, spent_on, paid_by) select '00000000-0000-0000-0000-0000000000e1', shared, 'Dinner', 'food', 3000, '2027-05-12', '00000000-0000-0000-0000-00000000008b' from t;
insert into public.expense_splits (expense_id, trip_id, user_id, share) select '00000000-0000-0000-0000-0000000000e1', shared, u, 1500 from t, unnest(array['00000000-0000-0000-0000-00000000008a', '00000000-0000-0000-0000-00000000008b']::uuid[]) u;
insert into public.settlements (trip_id, from_user, to_user, amount, paid_on) select shared, '00000000-0000-0000-0000-00000000008a', '00000000-0000-0000-0000-00000000008b', 500, '2027-05-13' from t;
insert into public.bookings (id, trip_id, kind, title, start_date, end_date) select '00000000-0000-0000-0000-0000000000b1', shared, 'stay', 'Hotel', '2027-05-12', '2027-05-13' from t;
insert into storage.objects (bucket_id, name, owner_id) select 'trip-files', shared || '/mine', '00000000-0000-0000-0000-00000000008b' from t;
insert into storage.objects (bucket_id, name, owner_id) select 'trip-files', shared || '/theirs', '00000000-0000-0000-0000-00000000008a' from t;
insert into storage.objects (bucket_id, name, owner_id) select 'trip-files', own || '/plan', '00000000-0000-0000-0000-00000000008b' from t;
insert into public.booking_files (booking_id, trip_id, path, name, size) select '00000000-0000-0000-0000-0000000000b1', shared, shared || '/' || n, n, 1 from t, unnest(array['mine', 'theirs']) n;
set constraints all immediate;
set constraints all deferred;

select ok(not has_function_privilege('anon', 'public.delete_account()', 'execute'), 'visitors cannot ask for it');
select ok(not has_function_privilege('anon', 'public.my_files()', 'execute'), 'nor list files');
select pg_temp.act_as('00000000-0000-0000-0000-00000000008a');
select set_eq('select public.my_files()', 'select shared || ''/'' || n from t, unnest(array[''mine'', ''theirs'']) n', 'files on your trip go with you, whoever added them');
select pg_temp.act_as('00000000-0000-0000-0000-00000000008b');
select set_eq('select public.my_files()', 'select shared || ''/mine'' from t union select own || ''/plan'' from t', 'on trips of others only those you added');
select throws_ok('select public.delete_account()', 'P0001', 'Delete the files first', 'no file stays behind out of reach');

-- After leaving, only their own file can still be reached.
select public.leave_trip((select shared from t));
select results_eq('select name from storage.objects where name like (select shared from t) || ''/%''', 'select shared || ''/mine'' from t', 'you keep reaching files you added, and no others');

reset role;
set local storage.allow_delete_query = 'true';
delete from storage.objects where owner_id = '00000000-0000-0000-0000-00000000008b';
select pg_temp.act_as('00000000-0000-0000-0000-00000000008b');
select lives_ok('select public.delete_account()', 'then the account can go');
reset role;
select lives_ok('set constraints all immediate', 'and nothing points to it any more');
set constraints all deferred;

select is((select count(*)::int from auth.users where email = 'goes@example.test'), 0, 'the email is gone');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-00000000008b' or display_name = 'Goes'), 0, 'so is the name');
select is((select count(*)::int from public.trips where id = (select own from t)), 0, 'and their own trip');
select is((select count(*)::int from public.leave_days where user_id = '00000000-0000-0000-0000-00000000008b') + (select count(*)::int from public.feedback where user_id = '00000000-0000-0000-0000-00000000008b'), 0, 'and days off and feedback');
select is((select count(*)::int from public.trip_members where trip_id = (select quiet from t)), 1, 'nothing is left on a trip without money');
select results_eq('select name from public.booking_files where trip_id = (select shared from t)', $$ values ('theirs') $$, 'a file that is gone is no longer listed');

select pg_temp.act_as('00000000-0000-0000-0000-00000000008a');
select results_eq(
  'select p.display_name, m.left_at is not null, e.amount from public.expenses e join public.trip_members m on m.trip_id = e.trip_id and m.user_id = e.paid_by join public.profiles p on p.id = m.user_id',
  $$ values ('Deleted account', true, 3000::bigint) $$, 'the friend still sees who paid, without a name');
select is((select sum(share)::int from public.expense_splits), 3000, 'the shares still add up');
select is((select count(*)::int from public.settlements s join public.expenses e on e.paid_by = s.to_user), 1, 'a payment belongs to the same nobody');
select is((select assigned_to from public.packing_items where title = 'Tent'), null, 'the tent has nobody to bring it');

create temp table nobody as select e.paid_by as id from public.expenses e where e.trip_id = (select shared from t);
delete from public.trips where id = (select shared from t);
reset role;
select is((select count(*)::int from public.profiles where id in (select id from nobody)), 0, 'nobody disappears with the trip');
select throws_ok($$ delete from auth.users where email = 'stays@example.test' $$, '23503', null, 'removing an account by hand still cannot take trips along unasked');

select * from finish();
rollback;
