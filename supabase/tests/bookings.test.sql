-- Runs beside real local data, so checks made as the database owner are limited to these people.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

create function pg_temp.act_as(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000002a', 'bookings-owner@example.test'),
  ('00000000-0000-0000-0000-00000000002b', 'bookings-outsider@example.test');

select pg_temp.act_as('00000000-0000-0000-0000-00000000002a');
select set_config('test.trip', (public.create_trip('One', '2027-05-10', '2027-05-12', 'EUR')).id::text, true);
select set_config('test.other', (public.create_trip('Two', '2027-05-10', '2027-05-12', 'EUR')).id::text, true);
create function pg_temp.trip() returns uuid language sql as $$ select current_setting('test.trip')::uuid $$;

select lives_ok($$ insert into public.bookings (id, trip_id, kind, title, start_date, end_date) values
  ('00000000-0000-0000-0000-0000000000b1', pg_temp.trip(), 'stay', 'Hotel', '2027-05-10', '2027-05-12'),
  ('00000000-0000-0000-0000-0000000000b2', pg_temp.trip(), 'flight', 'A1', '2027-05-10', '2027-05-10') $$, 'a member adds a stay and a flight');
select throws_ok($$ insert into public.bookings (trip_id, kind, title, start_date, end_date) values (pg_temp.trip(), 'stay', 'X', '2027-05-10', '2027-05-10') $$, '23514', null, 'a stay lasts at least one night');
select throws_ok($$ insert into public.bookings (trip_id, kind, title, start_date, end_date) values (pg_temp.trip(), 'flight', 'X', '2027-05-10', '2027-05-09') $$, '23514', null, 'nothing ends before it starts');
select throws_ok($$ update public.bookings set link = 'javascript:alert(1)' $$, '23514', null, 'only web links are accepted');
select throws_ok($$ update public.bookings set trip_id = current_setting('test.other')::uuid $$, '42501', null, 'a booking cannot be moved to another trip');

select lives_ok($$ update public.bookings set from_lat = 37.9, from_lng = 23.9, to_lat = 13.7, to_lng = 100.8 where kind = 'flight' $$, 'a member places both ends of a flight');
select throws_ok($$ update public.bookings set to_lng = null where kind = 'flight' $$, '23514', null, 'half a position is refused');

select lives_ok($$ insert into storage.objects (bucket_id, name) values ('trip-files', pg_temp.trip() || '/ticket.pdf') $$, 'a member uploads a file');
select lives_ok($$ insert into public.booking_files (booking_id, trip_id, path, name, size) values ('00000000-0000-0000-0000-0000000000b2', pg_temp.trip(), pg_temp.trip() || '/ticket.pdf', 'Εισιτήριο.pdf', 1000) $$, 'and attaches it');
select throws_ok($$ insert into public.booking_files (booking_id, trip_id, path, name, size) values ('00000000-0000-0000-0000-0000000000b2', current_setting('test.other')::uuid, current_setting('test.other') || '/x.pdf', 'x', 1) $$, '23503', null, 'a file belongs to the same trip as its booking');
select throws_ok($$ insert into public.booking_files (booking_id, trip_id, path, name, size) values ('00000000-0000-0000-0000-0000000000b2', pg_temp.trip(), current_setting('test.other') || '/x.pdf', 'x', 1) $$, '23514', null, 'a file path stays inside its trip');
select isnt_empty($$ select id from storage.objects where bucket_id = 'trip-files' $$, 'a member sees the file');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('trip-files', 'not-a-trip/x.pdf') $$, '42501', null, 'files cannot be put outside a trip');

select pg_temp.act_as('00000000-0000-0000-0000-00000000002b');
select is_empty($$ select id from public.bookings $$, 'an outsider sees no bookings');
select is_empty($$ select id from public.booking_files $$, 'an outsider sees no file names');
select is_empty($$ select id from storage.objects where bucket_id = 'trip-files' $$, 'an outsider sees no files');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('trip-files', pg_temp.trip() || '/x.pdf') $$, '42501', null, 'an outsider cannot upload');
select throws_ok($$ insert into public.bookings (trip_id, kind, title, start_date, end_date) values (pg_temp.trip(), 'flight', 'X', '2027-05-10', '2027-05-10') $$, '42501', null, 'an outsider cannot add bookings');

select set_config('request.jwt.claims', '', true), set_config('role', 'anon', true);
select throws_ok($$ select id from public.bookings $$, '42501', null, 'a visitor cannot read bookings');
select is_empty($$ select id from storage.objects where bucket_id = 'trip-files' $$, 'a visitor sees no files');
reset role;
select is((select public from storage.buckets where id = 'trip-files'), false, 'the bucket is private');

select * from finish();
rollback;
