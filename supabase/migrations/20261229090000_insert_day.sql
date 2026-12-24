-- Moves everything that is kept by day from a day on, one later or one earlier.
create function private.shift_days(trip uuid, from_day integer, by integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  meals jsonb;
begin
  update public.items i set day_index = i.day_index + by where i.trip_id = trip and i.day_index >= from_day;
  -- Taken out and put back, because two days would briefly share a number.
  with taken as (
    delete from public.skipped_meals m where m.trip_id = trip and m.day_index >= from_day returning m.day_index, m.meal
  )
  select jsonb_agg(taken) into meals from taken;
  insert into public.skipped_meals (trip_id, day_index, meal)
  select trip, m.day_index + by, m.meal from jsonb_to_recordset(coalesce(meals, '[]')) as m(day_index integer, meal text)
  where m.day_index + by <= 365;
end;
$$;

-- Adds an empty day. Before the first one the trip starts earlier, so no other date changes.
create function public.insert_day(trip uuid, at_day integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  days integer;
begin
  if not private.is_member(trip) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  select t.end_date - t.start_date + 1 into days from public.trips t where t.id = trip for update;
  if at_day is null or at_day not between 0 and days then
    raise exception 'That day is outside the trip' using errcode = '23514';
  end if;
  update public.trips t
  set start_date = t.start_date - (at_day = 0)::integer, end_date = t.end_date + (at_day > 0)::integer
  where t.id = trip;
  perform private.shift_days(trip, at_day, 1);
end;
$$;

-- Takes out a day with no stops, so nothing that was planned is ever lost.
create function public.remove_empty_day(trip uuid, at_day integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  days integer;
begin
  if not private.is_member(trip) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  select t.end_date - t.start_date + 1 into days from public.trips t where t.id = trip for update;
  if at_day is null or at_day not between 0 and days - 1 or days < 2 then
    raise exception 'That day is outside the trip' using errcode = '23514';
  end if;
  if exists (select 1 from public.items i where i.trip_id = trip and i.day_index = at_day) then
    raise exception 'That day has stops' using errcode = '23514';
  end if;
  delete from public.skipped_meals m where m.trip_id = trip and m.day_index = at_day;
  -- Before the trip gets shorter, which would send the last day to Ideas.
  perform private.shift_days(trip, at_day + 1, -1);
  update public.trips t
  set start_date = t.start_date + (at_day = 0)::integer, end_date = t.end_date - (at_day > 0)::integer
  where t.id = trip;
end;
$$;

revoke execute on function private.shift_days from public;
revoke execute on function public.insert_day, public.remove_empty_day from public, anon;
grant execute on function public.insert_day, public.remove_empty_day to authenticated;
