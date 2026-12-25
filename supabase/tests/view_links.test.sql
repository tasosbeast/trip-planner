begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when who is null then '' else json_build_object('sub', who, 'role', 'authenticated')::text end, true);
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, true);
end;
$$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000003a', 'owner3@example.test', '{"display_name": "Ownername"}'),
  ('00000000-0000-0000-0000-00000000003b', 'friend3@example.test', '{"display_name": "Friend"}');
create temp table link (n int, token text);
grant all on link to authenticated, anon;
create function pg_temp.token(which int) returns text language sql as $$ select token from link where n = which $$;

select pg_temp.act_as('00000000-0000-0000-0000-00000000003a');
create temp table t as select id from public.create_trip('Lisbon', '2027-05-12', '2027-05-15', 'EUR');
grant select on t to authenticated, anon;
create function pg_temp.trip() returns uuid language sql as $$ select id from t $$;
update public.trips set budget = 987654 where id = pg_temp.trip();
insert into public.items (trip_id, type, title, day_index, address, notes, link, booking_ref, planned_cost)
  values (pg_temp.trip(), 'sight', 'Castle', 0, 'Hill street 1', 'SECRET note', 'https://secret.example', 'SECRETREF', 987654);
insert into public.items (trip_id, type, title) values (pg_temp.trip(), 'sight', 'SECRET idea');
insert into public.bookings (trip_id, kind, title, start_date, start_time, end_date, booking_ref, cost, link, notes)
  values (pg_temp.trip(), 'flight', 'A3 750', '2027-05-12', '08:10', '2027-05-12', 'SECRETREF', 987654, 'https://secret.example', 'SECRET note');
select public.create_trip('SECRET other trip', '2027-06-12', '2027-06-15', 'EUR');

insert into link select 1, public.create_view_link(pg_temp.trip());
select is(char_length(pg_temp.token(1)), 64, 'the link carries 256 random bits');
select throws_ok($$ select token_hash from public.trip_view_links $$, '42501', null, 'not even the hash can be read');
select is((select count(*) from public.trip_view_links)::int, 1, 'the owner sees that a link is out');
select throws_ok($$ insert into public.trip_view_links (trip_id, token_hash) values (pg_temp.trip(), 'x') $$, '42501', null, 'links are only made by the function');
insert into link select 9, public.create_invite(pg_temp.trip());

-- Someone without an account
select pg_temp.act_as(null);
select is(public.view_trip(pg_temp.token(1)) ->> 'name', 'Lisbon', 'the link shows the trip without an account');
select is(jsonb_array_length(public.view_trip(pg_temp.token(1)) -> 'items'), 1, 'with the stops that have a day');
select is(public.view_trip(pg_temp.token(1)) #>> '{bookings,0,start_time}', '08:10:00', 'and the tickets');
select unalike(public.view_trip(pg_temp.token(1))::text, '%secret%', 'without references, notes, links or ideas');
select unalike(public.view_trip(pg_temp.token(1))::text, '%SECRET%', 'or other trips');
select unalike(public.view_trip(pg_temp.token(1))::text, '%987654%', 'or money');
select unalike(public.view_trip(pg_temp.token(1))::text, '%Ownername%', 'or names of people');
select is((select array_agg(k order by k) from jsonb_object_keys(public.view_trip(pg_temp.token(1))) k), array['bookings', 'end_date', 'items', 'name', 'start_date'], 'and nothing else');
select is(public.view_trip('wrong'), null, 'a wrong link shows nothing');
select is(public.view_trip(null), null, 'nor does an empty one');
select is(public.view_trip(pg_temp.token(9)), null, 'an invite link is not a view link');
select throws_ok($$ select title from public.items $$, '42501', null, 'the tables stay closed');
select throws_ok($$ select public.create_view_link(pg_temp.trip()) $$, '42501', null, 'a visitor cannot make a link');

-- A friend on the trip
select pg_temp.act_as('00000000-0000-0000-0000-00000000003b');
select throws_ok($$ select public.join_trip(pg_temp.token(1)) $$, 'P0002', null, 'a view link does not let you join');
select public.join_trip(pg_temp.token(9));
select throws_ok($$ select public.create_view_link(pg_temp.trip()) $$, 'P0002', null, 'a friend cannot make a link');
select throws_ok($$ select public.revoke_view_link(pg_temp.trip()) $$, 'P0002', null, 'nor turn it off');
select is_empty($$ select trip_id from public.trip_view_links $$, 'nor see that there is one');

-- Turning it off
select pg_temp.act_as('00000000-0000-0000-0000-00000000003a');
insert into link select 2, public.create_view_link(pg_temp.trip());
select is(public.view_trip(pg_temp.token(1)), null, 'a new link replaces the one before');
select public.revoke_view_link(pg_temp.trip());
select is(public.view_trip(pg_temp.token(2)), null, 'a link that is turned off shows nothing');
insert into link select 3, public.create_view_link(pg_temp.trip());
select isnt(public.view_trip(pg_temp.token(3)), null, 'and a new one works again');
select public.remove_member(pg_temp.trip(), '00000000-0000-0000-0000-00000000003b');
select is(public.view_trip(pg_temp.token(3)), null, 'removing someone turns it off as well');

reset role;
select * from finish();
rollback;
