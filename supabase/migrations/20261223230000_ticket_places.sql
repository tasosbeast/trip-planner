-- Where a journey starts and ends, so the map can draw it.
alter table public.bookings
  add column from_lat double precision check (from_lat between -90 and 90),
  add column from_lng double precision check (from_lng between -180 and 180),
  add column to_lat double precision check (to_lat between -90 and 90),
  add column to_lng double precision check (to_lng between -180 and 180),
  add constraint whole_from check ((from_lat is null) = (from_lng is null)),
  add constraint whole_to check ((to_lat is null) = (to_lng is null));
grant update (from_lat, from_lng, to_lat, to_lng) on public.bookings to authenticated;
