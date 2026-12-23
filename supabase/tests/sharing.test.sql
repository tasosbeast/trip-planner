-- Runs beside real local data, so checks made as the database owner are limited to these people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000002a', 'owner2@example.test', '{"display_name": "Owner"}'),
  ('00000000-0000-0000-0000-00000000002b', 'friend2@example.test', '{"display_name": "Friend"}'),
  ('00000000-0000-0000-0000-00000000002c', 'other2@example.test', '{"display_name": "Other"}');
create temp table link (n int, token text);
grant all on link to authenticated, anon;
create function pg_temp.token(which int) returns text language sql as $$ select token from link where n = which $$;

select pg_temp.act_as('00000000-0000-0000-0000-00000000002a');
create temp table t as select id from public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR');
grant select on t to authenticated, anon;
create function pg_temp.trip() returns uuid language sql as $$ select id from t $$;

insert into link select 1, public.create_invite(pg_temp.trip());
select is(char_length(pg_temp.token(1)), 64, 'the link carries 256 random bits');
select throws_ok($$ select token_hash from public.trip_invites $$, '42501', null, 'not even the hash can be read');
select is((select expires_at - created_at from public.trip_invites), interval '14 days', 'a link lasts 14 days');
select throws_ok($$ insert into public.trip_members (trip_id, user_id, role) values (pg_temp.trip(), '00000000-0000-0000-0000-00000000002c', 'editor') $$, '42501', null, 'people cannot be added without their say');

-- A friend with the link
select pg_temp.act_as('00000000-0000-0000-0000-00000000002b');
select is_empty($$ select id from public.trips $$, 'the trip is hidden before joining');
select results_eq($$ select name, invited_by, joined from public.preview_invite(pg_temp.token(1)) $$, $$ values ('Lisbon'::text, 'Owner'::text, false) $$, 'the link shows what it is for');
select is_empty($$ select * from public.preview_invite('wrong') $$, 'a wrong link shows nothing');
select throws_ok($$ select public.join_trip('wrong') $$, 'P0002', null, 'a wrong link does not work');
select throws_ok($$ select public.join_trip(null) $$, 'P0002', null, 'an empty link does not work');
select is(public.join_trip(pg_temp.token(1)), pg_temp.trip(), 'the link joins the trip');
select lives_ok($$ select public.join_trip(pg_temp.token(1)) $$, 'joining twice is harmless');
select is((select count(*) from public.trip_members)::int, 2, 'and does not repeat the person');
select is((select role from public.trip_members where user_id = '00000000-0000-0000-0000-00000000002b'), 'editor', 'who joins as an editor');
select lives_ok($$ insert into public.items (trip_id, type, title) values (pg_temp.trip(), 'sight', 'Castle') $$, 'a friend changes the plan');
select is_empty($$ select trip_id from public.trip_invites $$, 'a friend sees no invitations');
select throws_ok($$ select public.create_invite(pg_temp.trip()) $$, 'P0002', null, 'a friend cannot invite');
select throws_ok($$ select public.revoke_invite(pg_temp.trip()) $$, 'P0002', null, 'a friend cannot turn off the link');
select throws_ok($$ select public.remove_member(pg_temp.trip(), '00000000-0000-0000-0000-00000000002a') $$, 'P0002', null, 'a friend cannot remove anyone');

-- Leaving and coming back
select lives_ok($$ select public.leave_trip(pg_temp.trip()) $$, 'a friend can leave');
select is_empty($$ select id from public.items $$, 'and then sees nothing');
select lives_ok($$ select public.join_trip(pg_temp.token(1)) $$, 'and can return with a link that still works');

-- The owner
select pg_temp.act_as('00000000-0000-0000-0000-00000000002a');
select throws_ok($$ select public.leave_trip(pg_temp.trip()) $$, 'P0002', null, 'the owner cannot leave');
select throws_ok($$ select public.remove_member(pg_temp.trip(), '00000000-0000-0000-0000-00000000002a') $$, 'P0002', null, 'nor be removed');
select lives_ok($$ select public.remove_member(pg_temp.trip(), '00000000-0000-0000-0000-00000000002b') $$, 'the owner removes someone');
select isnt((select left_at from public.trip_members where user_id = '00000000-0000-0000-0000-00000000002b'), null, 'who stays in the history');

select pg_temp.act_as('00000000-0000-0000-0000-00000000002b');
select is_empty($$ select id from public.trips $$, 'a removed person sees nothing');
select throws_ok($$ select public.join_trip(pg_temp.token(1)) $$, 'P0002', null, 'and cannot use the old link to return');

select pg_temp.act_as('00000000-0000-0000-0000-00000000002a');
insert into link select 2, public.create_invite(pg_temp.trip());
insert into link select 3, public.create_invite(pg_temp.trip());
select pg_temp.act_as('00000000-0000-0000-0000-00000000002c');
select throws_ok($$ select public.join_trip(pg_temp.token(2)) $$, 'P0002', null, 'a new link replaces the one before');
reset role;
update public.trip_invites set expires_at = now() where trip_id = pg_temp.trip();
select pg_temp.act_as('00000000-0000-0000-0000-00000000002c');
select throws_ok($$ select public.join_trip(pg_temp.token(3)) $$, 'P0002', null, 'an expired link does not work');
select is_empty($$ select * from public.preview_invite(pg_temp.token(3)) $$, 'nor show the trip');

-- Live updates
select set_config('realtime.topic', 'trip:' || pg_temp.trip(), true);
select is_empty($$ select id from realtime.messages $$, 'an outsider hears nothing');
select throws_ok($$ insert into realtime.messages (topic, extension, event, private) values ('trip:' || pg_temp.trip(), 'broadcast', 'changed', true) $$, '42501', null, 'nobody can fake a change');
select pg_temp.act_as('00000000-0000-0000-0000-00000000002a');
select isnt_empty($$ select id from realtime.messages $$, 'a member hears about changes');
select is_empty($$ select id from realtime.messages where topic = 'trip:' || pg_temp.trip() and payload - 'id' <> '{}'::jsonb $$, 'which say nothing about the trip');

select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select public.preview_invite(pg_temp.token(3)) $$, '42501', null, 'a visitor must sign in first');

reset role;
select * from finish();
rollback;
