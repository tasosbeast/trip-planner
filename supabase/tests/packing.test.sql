begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000004a', 'owner4@example.test', '{"display_name": "Owner"}'),
  ('00000000-0000-0000-0000-00000000004b', 'friend4@example.test', '{"display_name": "Friend"}'),
  ('00000000-0000-0000-0000-00000000004c', 'other4@example.test', '{"display_name": "Other"}');

select pg_temp.act_as('00000000-0000-0000-0000-00000000004a');
create temp table t as select id, public.create_invite(id) as token from public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR');
grant select on t to authenticated, anon;
create function pg_temp.trip() returns uuid language sql as $$ select id from t $$;

select lives_ok($$ insert into public.packing_items (trip_id, title) values (pg_temp.trip(), 'Tent') $$, 'a member adds something');
select results_eq($$ select title, assigned_to, packed from public.packing_items $$, $$ values ('Tent'::text, null::uuid, false) $$, 'which nobody brings yet');
select throws_ok($$ insert into public.packing_items (trip_id, title) values (pg_temp.trip(), '  ') $$, '23514', null, 'it needs a name');
select throws_ok($$ insert into public.packing_items (trip_id, title, assigned_to) values (pg_temp.trip(), 'Rope', '00000000-0000-0000-0000-00000000004c') $$, '23503', null, 'only people on the trip can bring it');
select throws_ok($$ update public.packing_items set trip_id = gen_random_uuid() $$, '42501', null, 'it stays with its trip');

select pg_temp.act_as('00000000-0000-0000-0000-00000000004c');
select is_empty($$ select id from public.packing_items $$, 'an outsider sees nothing');
select throws_ok($$ insert into public.packing_items (trip_id, title) values (pg_temp.trip(), 'Rope') $$, '42501', null, 'and adds nothing');
update public.packing_items set packed = true;
delete from public.packing_items;

select pg_temp.act_as('00000000-0000-0000-0000-00000000004b');
select public.join_trip((select token from t));
select results_eq($$ select title, packed from public.packing_items $$, $$ values ('Tent'::text, false) $$, 'an outsider changed and removed nothing, and a friend sees the list');
select lives_ok($$ update public.packing_items set assigned_to = '00000000-0000-0000-0000-00000000004b', packed = true $$, 'a friend can take it on and pack it');
select public.leave_trip(pg_temp.trip());
select is_empty($$ select id from public.packing_items $$, 'who left sees nothing');

select pg_temp.act_as('00000000-0000-0000-0000-00000000004a');
select is((select count(*) from public.packing_items)::int, 1, 'but the thing stays on the list');
create temp table shown as select public.create_view_link(pg_temp.trip()) as token;
select unalike(public.view_trip((select token from shown))::text, '%Tent%', 'a view link does not show the list');
select set_config('realtime.topic', 'trip:' || pg_temp.trip(), true);
create temp table told as select count(*) n from realtime.messages;
delete from public.packing_items;
select is((select count(*) from realtime.messages) - (select n from told), 1::bigint, 'others hear about a change');
insert into public.packing_items (trip_id, title, assigned_to) values (pg_temp.trip(), 'Map', '00000000-0000-0000-0000-00000000004a');
select lives_ok($$ delete from public.trips where id = pg_temp.trip() $$, 'a trip with a list can be deleted');
reset role;
select is_empty($$ select id from public.packing_items where trip_id = pg_temp.trip() $$, 'and takes the list with it');

select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select id from public.packing_items $$, '42501', null, 'a visitor sees nothing');
reset role;
select * from finish();
rollback;
