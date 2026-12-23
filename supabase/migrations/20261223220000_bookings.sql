create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('stay', 'flight', 'train', 'bus', 'ferry', 'car')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  start_date date not null,
  start_time time,
  end_date date not null,
  end_time time,
  from_place text check (char_length(from_place) <= 200),
  to_place text check (char_length(to_place) <= 200),
  address text check (char_length(address) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  booking_ref text check (char_length(booking_ref) <= 200),
  cost bigint check (cost >= 0),
  link text check (link ~* '^https?://' and char_length(link) <= 2000),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whole_location check ((lat is null) = (lng is null)),
  constraint in_order check (case when kind = 'stay' then end_date > start_date else end_date >= start_date end),
  unique (id, trip_id)
);
comment on table public.bookings is 'Stays and tickets. Real dates, unlike stops, so changing the plan never moves a flight.';
comment on column public.bookings.start_time is 'Local time at the place of departure or check-in';
comment on column public.bookings.end_time is 'Local time at the place of arrival or check-out';
create index bookings_by_trip on public.bookings (trip_id, start_date);
create trigger touch_updated_at before update on public.bookings
  for each row execute function private.touch_updated_at();

create table public.booking_files (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null,
  trip_id uuid not null,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 255),
  size integer not null check (size between 1 and 10485760),
  created_at timestamptz not null default now(),
  foreign key (booking_id, trip_id) references public.bookings (id, trip_id) on delete cascade,
  constraint path_in_trip check (path like trip_id::text || '/%')
);
create index booking_files_by_booking on public.booking_files (booking_id);

alter table public.bookings enable row level security;
alter table public.booking_files enable row level security;
revoke all on public.bookings, public.booking_files from anon, authenticated;
grant select, insert, delete on public.bookings, public.booking_files to authenticated;
grant update (kind, title, start_date, start_time, end_date, end_time, from_place, to_place, address, lat, lng, booking_ref, cost, link, notes)
  on public.bookings to authenticated;

create policy "Members see bookings" on public.bookings for select to authenticated using (private.is_member(trip_id));
create policy "Members add bookings" on public.bookings for insert to authenticated with check (private.is_member(trip_id));
create policy "Members change bookings" on public.bookings for update to authenticated
  using (private.is_member(trip_id)) with check (private.is_member(trip_id));
create policy "Members delete bookings" on public.bookings for delete to authenticated using (private.is_member(trip_id));

create policy "Members see file names" on public.booking_files for select to authenticated using (private.is_member(trip_id));
create policy "Members attach files" on public.booking_files for insert to authenticated with check (private.is_member(trip_id));
create policy "Members detach files" on public.booking_files for delete to authenticated using (private.is_member(trip_id));

-- Files are stored as <trip id>/<random name>. Anything else belongs to nobody.
create function private.is_member_of_path(path text) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  return private.is_member(split_part(path, '/', 1)::uuid);
exception when invalid_text_representation then
  return false;
end;
$$;
revoke execute on function private.is_member_of_path from public;
grant execute on function private.is_member_of_path to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-files', 'trip-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);

create policy "Members open trip files" on storage.objects for select to authenticated
  using (bucket_id = 'trip-files' and private.is_member_of_path(name));
create policy "Members upload trip files" on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-files' and private.is_member_of_path(name));
create policy "Members delete trip files" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-files' and private.is_member_of_path(name));
