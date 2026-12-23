-- One row per trip for the front page, so a long trip does not send its whole plan.
-- Runs as the caller: row-level security limits every part to trips they are on.
create function public.trip_overview()
returns table (trip_id uuid, stops integer, flights integer, places jsonb, journeys jsonb)
language sql stable security invoker set search_path = ''
as $$
  select
    t.id,
    (select count(*)::integer from public.items i where i.trip_id = t.id and i.day_index is not null),
    (select count(*)::integer from public.bookings b where b.trip_id = t.id and b.kind = 'flight'),
    -- About 10 km apart is enough on a map of the world.
    (select coalesce(jsonb_agg(distinct jsonb_build_array(round(p.lng::numeric, 1), round(p.lat::numeric, 1))), '[]'::jsonb)
      from (
        select i.lng, i.lat from public.items i where i.trip_id = t.id and i.day_index is not null and i.lat is not null
        union all
        select b.lng, b.lat from public.bookings b where b.trip_id = t.id and b.lat is not null
      ) p),
    (select coalesce(jsonb_agg(distinct jsonb_build_array(round(b.from_lng::numeric, 1), round(b.from_lat::numeric, 1), round(b.to_lng::numeric, 1), round(b.to_lat::numeric, 1))), '[]'::jsonb)
      from public.bookings b where b.trip_id = t.id and b.from_lat is not null and b.to_lat is not null)
  from public.trips t;
$$;
revoke all on function public.trip_overview() from public, anon;
grant execute on function public.trip_overview() to authenticated;
