-- Runs beside real local data, so checks made as the database owner are limited to these people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.test', '{"display_name": "  Owner  "}'),
  ('00000000-0000-0000-0000-00000000000b', 'editor@example.test', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'outsider@example.test', '{"display_name": "Outsider"}'),
  ('00000000-0000-0000-0000-00000000000d', 'former@example.test', '{"display_name": "Former"}');

select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'Owner', 'sign-up creates a trimmed profile');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'Traveller', 'a missing name does not expose the email');

-- Owner
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR', 120000) $$, 'a signed-in person creates a trip');
select is((select role from public.trip_members), 'owner', 'the creator becomes the owner');
select throws_ok($$ select public.create_trip('Backwards', '2027-05-12', '2027-05-11', 'EUR') $$, '23514', null, 'the end cannot precede the start');
select throws_ok($$ select public.create_trip('Endless', '2027-05-12', '2028-05-12', 'EUR') $$, '23514', null, 'a trip lasts at most 366 days');
select throws_ok($$ insert into public.trips (name, start_date, end_date, currency, owner_id) values ('x', '2027-01-01', '2027-01-01', 'EUR', '00000000-0000-0000-0000-00000000000a') $$, '42501', null, 'trips cannot bypass create_trip');
select throws_ok($$ update public.trips set owner_id = '00000000-0000-0000-0000-00000000000c' $$, '42501', null, 'the owner cannot be changed');

reset role;
insert into public.trip_members (trip_id, user_id, role, left_at)
select id, '00000000-0000-0000-0000-00000000000b'::uuid, 'editor', null from public.trips where owner_id = '00000000-0000-0000-0000-00000000000a'
union all
select id, '00000000-0000-0000-0000-00000000000d'::uuid, 'editor', now() from public.trips where owner_id = '00000000-0000-0000-0000-00000000000a';

-- Editor
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select results_eq($$ update public.trips set name = 'Lisbon in May' returning name $$, array['Lisbon in May'], 'an editor changes the trip');
select is_empty($$ delete from public.trips returning id $$, 'an editor cannot delete the trip');
select throws_ok($$ update public.trip_members set role = 'owner' $$, '42501', null, 'an editor cannot promote themselves');
select is((select count(*) from public.profiles)::int, 3, 'members see each other, past members included, and nobody else');
select is_empty($$ update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000a' returning id $$, 'nobody changes another profile');

-- Outsider and former member
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is_empty($$ select id from public.trips $$, 'an outsider sees no trip');
select is_empty($$ select user_id from public.trip_members $$, 'an outsider sees no members');
select is_empty($$ update public.trips set name = 'Hacked' returning id $$, 'an outsider cannot change the trip');
select throws_ok($$ insert into public.trip_members (trip_id, user_id, role) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000c', 'editor') $$, '42501', null, 'an outsider cannot add themselves');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is_empty($$ select id from public.trips $$, 'someone who left loses access');

-- Signed out
select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select id from public.trips $$, '42501', null, 'a visitor cannot read trips');
select throws_ok($$ select public.create_trip('x', '2027-01-01', '2027-01-01', 'EUR') $$, '42501', null, 'a visitor cannot create trips');

-- Owner deletes
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select isnt_empty($$ delete from public.trips returning id $$, 'the owner deletes the trip');
reset role;
select is((select count(*) from public.trip_members where user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000d'))::int, 0, 'deleting a trip removes its members');

select * from finish();
rollback;
