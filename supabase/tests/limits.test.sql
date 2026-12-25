begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000007a', 'owner7@example.test', '{"display_name": "Owner"}'),
  ('00000000-0000-0000-0000-00000000007b', 'friend7@example.test', '{"display_name": "Friend"}');

select pg_temp.act_as('00000000-0000-0000-0000-00000000007a');
create temp table t as select (public.create_trip('Trip ' || n, '2027-05-12', '2027-05-15', 'EUR')).id as id, n from generate_series(1, 50) n;
grant select on t to authenticated;
create function pg_temp.trip(which int) returns uuid language sql as $$ select id from t where n = which $$;
create temp table invite as select public.create_invite(pg_temp.trip(1)) as token;
grant select on invite to authenticated;

select throws_ok($$ select public.create_trip('One more', '2027-05-12', '2027-05-15', 'EUR') $$, 'LIMIT', null, 'nobody has more than fifty trips');
delete from public.trips where id = pg_temp.trip(50);
select lives_ok($$ select public.create_trip('One more', '2027-05-12', '2027-05-15', 'EUR') $$, 'deleting one makes room');

select lives_ok($$ insert into public.packing_items (trip_id, title) select pg_temp.trip(1 + n % 2), 'Thing' from generate_series(1, 2000) n $$, 'a long list fits');
select throws_ok($$ insert into public.packing_items (trip_id, title) values (pg_temp.trip(3), 'Thing') $$, 'LIMIT', 'There is no room for more things to pack. The trips of one person can have 2000 together.', 'the trips of one person share the room');
select lives_ok($$ insert into public.items (trip_id, title, type) values (pg_temp.trip(3), 'Castle', 'sight') $$, 'other things have their own room');

select pg_temp.act_as('00000000-0000-0000-0000-00000000007b');
select public.join_trip((select token from invite));
select throws_ok($$ insert into public.packing_items (trip_id, title) values (pg_temp.trip(1), 'Thing') $$, 'LIMIT', null, 'a friend does not get around it');
create temp table own as select (public.create_trip('Own', '2027-05-12', '2027-05-15', 'EUR')).id as id;
select lives_ok($$ insert into public.packing_items (trip_id, title) select id, 'Thing' from own $$, 'but has room on trips of their own');

select lives_ok($$ insert into public.leave_days (day) select '2027-01-01'::date + n from generate_series(1, 2000) n $$, 'days off fit');
select throws_ok($$ insert into public.leave_days (day) values ('2040-01-01') $$, 'LIMIT', null, 'but not without end');

-- As the storage service saves them, with their size.
reset role;
create function pg_temp.store(files int, bytes bigint) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  select 'trip-files', pg_temp.trip(1) || '/' || gen_random_uuid(), '00000000-0000-0000-0000-00000000007a', jsonb_build_object('size', bytes) from generate_series(1, files);
$$;
select lives_ok($$ select pg_temp.store(10, 10485760) $$, 'a hundred megabytes fit');
select throws_ok($$ select pg_temp.store(1, 1) $$, 'LIMIT', null, 'and not one byte more');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('trip-files', pg_temp.trip(1) || '/other', '00000000-0000-0000-0000-00000000007b', '{"size": 10485760}') $$, 'everyone has their own room');
insert into storage.objects (bucket_id, name, owner_id, metadata)
  select 'trip-files', pg_temp.trip(1) || '/small' || n, '00000000-0000-0000-0000-00000000007b', '{"size": 1}' from generate_series(1, 99) n;
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('trip-files', pg_temp.trip(1) || '/last', '00000000-0000-0000-0000-00000000007b', '{"size": 1}') $$, 'LIMIT', null, 'nor more than a hundred small ones');

select * from finish();
rollback;
