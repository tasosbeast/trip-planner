-- Applies a whole plan at once, so a lost connection never leaves half of it.
create function public.arrange_items(trip uuid, places jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(trip) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(places) <> 'array' or jsonb_array_length(places) > 2000 then
    raise exception 'Expected a list of stops' using errcode = '22023';
  end if;
  perform 1 from public.trips t where t.id = trip for update;
  perform private.check_day(trip, p.day)
  from (select distinct (x ->> 'day')::integer as day from jsonb_array_elements(places) x) p;

  -- Stops someone else deleted meanwhile are simply not there to move.
  update public.items i
  set day_index = p.day, position = p.position, travel_mode = p.mode
  from jsonb_to_recordset(places) as p(id uuid, day integer, position integer, mode text)
  where i.id = p.id and i.trip_id = trip;

  -- Stops someone else added meanwhile go after the planned ones.
  update public.items i set position = o.rank
  from (
    select n.id, (row_number() over (
      partition by n.day_index
      order by n.position, (exists (select 1 from jsonb_array_elements(places) x where (x ->> 'id')::uuid = n.id)) desc, n.id
    ) - 1)::integer as rank
    from public.items n where n.trip_id = trip
  ) o
  where o.id = i.id and i.position <> o.rank;
end;
$$;
revoke execute on function public.arrange_items from public, anon;
grant execute on function public.arrange_items to authenticated;
