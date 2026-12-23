create table public.items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  type text not null check (type in ('sight', 'food', 'stay', 'transport', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  day_index integer check (day_index >= 0),
  position integer not null,
  time time,
  visit_minutes integer check (visit_minutes between 1 and 1440),
  travel_mode text check (travel_mode in ('walk', 'bike', 'metro', 'tram', 'bus', 'train', 'car', 'taxi', 'ferry', 'plane')),
  address text check (char_length(address) <= 300),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  notes text check (char_length(notes) <= 4000),
  link text check (link ~* '^https?://' and char_length(link) <= 2000),
  booking_ref text check (char_length(booking_ref) <= 200),
  planned_cost bigint check (planned_cost >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whole_location check ((lat is null) = (lng is null))
);
comment on column public.items.day_index is 'Days from the trip start; null means Ideas';
comment on column public.items.travel_mode is 'How you get here from the previous stop';
comment on column public.items.planned_cost is 'Integer minor units of the trip currency';
create index items_by_day on public.items (trip_id, day_index, position);

create trigger touch_updated_at before update on public.items
  for each row execute function private.touch_updated_at();

create function private.check_day(trip uuid, day integer) returns void
language plpgsql stable set search_path = '' as $$
begin
  if day > (select t.end_date - t.start_date from public.trips t where t.id = trip) then
    raise exception 'That day is outside the trip' using errcode = '23514';
  end if;
end;
$$;

create function private.place_new_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform private.check_day(new.trip_id, new.day_index);
  if new.position is null then
    select coalesce(max(i.position) + 1, 0) into new.position
    from public.items i
    where i.trip_id = new.trip_id and i.day_index is not distinct from new.day_index;
  end if;
  return new;
end;
$$;
create trigger place_new_item before insert on public.items
  for each row execute function private.place_new_item();

-- Definer because day and position are not directly writable. Membership is checked first.
create function public.move_item(item uuid, to_day integer, before_item uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
  spot integer;
begin
  select i.trip_id into trip from public.items i where i.id = item;
  if trip is null or not private.is_member(trip) then
    raise exception 'Stop not found' using errcode = 'P0002';
  end if;
  -- One reorder at a time per trip.
  perform 1 from public.trips t where t.id = trip for update;
  perform private.check_day(trip, to_day);

  -- An unknown or moved "before" stop means the end of the day.
  select i.position into spot from public.items i
  where i.id = before_item and i.trip_id = trip and i.day_index is not distinct from to_day;

  update public.items i set position = i.position + 1
  where i.trip_id = trip and i.day_index is not distinct from to_day and i.position >= spot;
  update public.items i
  set day_index = to_day,
      position = coalesce(spot, (
        select coalesce(max(o.position) + 1, 0) from public.items o
        where o.trip_id = trip and o.day_index is not distinct from to_day and o.id <> item
      ))
  where i.id = item;

  update public.items i set position = o.rank
  from (
    select n.id, (row_number() over (partition by n.day_index order by n.position, n.id) - 1)::integer as rank
    from public.items n where n.trip_id = trip
  ) o
  where o.id = i.id and i.position <> o.rank;
end;
$$;

-- Stops on days that no longer exist go to Ideas instead of vanishing.
create function private.keep_items_when_shortened() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.items i
  set day_index = null, position = o.rank
  from (
    select n.id,
      coalesce((select max(e.position) + 1 from public.items e where e.trip_id = new.id and e.day_index is null), 0)
        + (row_number() over (order by n.day_index, n.position) - 1)::integer as rank
    from public.items n
    where n.trip_id = new.id and n.day_index > new.end_date - new.start_date
  ) o
  where o.id = i.id;
  return new;
end;
$$;
create trigger keep_items_when_shortened after update of start_date, end_date on public.trips
  for each row when (new.end_date - new.start_date < old.end_date - old.start_date)
  execute function private.keep_items_when_shortened();

revoke execute on function private.check_day, private.place_new_item, private.keep_items_when_shortened from public;
grant execute on function private.check_day to authenticated;
revoke execute on function public.move_item from public, anon;
grant execute on function public.move_item to authenticated;

alter table public.items enable row level security;
revoke all on public.items from anon, authenticated;
grant select, insert, delete on public.items to authenticated;
grant update (type, title, time, visit_minutes, travel_mode, address, lat, lng, notes, link, booking_ref, planned_cost)
  on public.items to authenticated;

create policy "Members see stops" on public.items for select to authenticated using (private.is_member(trip_id));
create policy "Members add stops" on public.items for insert to authenticated with check (private.is_member(trip_id));
create policy "Members change stops" on public.items for update to authenticated
  using (private.is_member(trip_id)) with check (private.is_member(trip_id));
create policy "Members delete stops" on public.items for delete to authenticated using (private.is_member(trip_id));
