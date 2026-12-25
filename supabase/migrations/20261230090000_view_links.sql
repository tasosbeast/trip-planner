-- Links to look at a trip without an account. They work until the owner turns them off.
create table public.trip_view_links (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  -- Only a hash is kept, so reading the table is not enough to see a trip.
  token_hash bytea not null unique,
  created_at timestamptz not null default now()
);
alter table public.trip_view_links enable row level security;
revoke all on public.trip_view_links from anon, authenticated;
grant select (trip_id, created_at) on public.trip_view_links to authenticated;
create policy "Owner sees the view link" on public.trip_view_links for select to authenticated using (private.is_owner(trip_id));

create function public.revoke_view_link(trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner(trip);
  delete from public.trip_view_links l where l.trip_id = trip;
end;
$$;

-- Returns the secret part of the link, which cannot be shown again. Replaces any earlier link.
create function public.create_view_link(trip uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  perform public.revoke_view_link(trip);
  insert into public.trip_view_links (trip_id, token_hash) values (trip, private.hash_token(token));
  return token;
end;
$$;

-- What anyone with the link sees, signed in or not. null when it does not work.
-- Every field is named here, so nothing added to these tables later is shown by accident.
-- Left out on purpose: booking references, costs, notes, links, files, ideas and people.
create function public.view_trip(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', t.name, 'start_date', t.start_date, 'end_date', t.end_date,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'type', i.type, 'title', i.title, 'day_index', i.day_index, 'position', i.position,
        'time', i.time, 'visit_minutes', i.visit_minutes, 'travel_mode', i.travel_mode,
        'address', i.address, 'lat', i.lat, 'lng', i.lng
      ) order by i.position)
      from public.items i where i.trip_id = t.id and i.day_index is not null
    ), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'kind', b.kind, 'title', b.title,
        'start_date', b.start_date, 'start_time', b.start_time, 'end_date', b.end_date, 'end_time', b.end_time,
        'from_place', b.from_place, 'to_place', b.to_place,
        'from_lat', b.from_lat, 'from_lng', b.from_lng, 'to_lat', b.to_lat, 'to_lng', b.to_lng,
        'transfer_mode', b.transfer_mode, 'address', b.address, 'lat', b.lat, 'lng', b.lng
      ) order by b.start_date, b.start_time)
      from public.bookings b where b.trip_id = t.id
    ), '[]'::jsonb)
  )
  from public.trip_view_links l
  join public.trips t on t.id = l.trip_id
  where l.token_hash = private.hash_token(token);
$$;

-- Now turns off both links, or the person could still look in.
create or replace function public.remove_member(trip uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner(trip);
  update public.trip_members m set left_at = now()
  where m.trip_id = trip and m.user_id = member and m.role <> 'owner' and m.left_at is null;
  if not found then
    raise exception 'Person not found' using errcode = 'P0002';
  end if;
  update public.trip_invites i set revoked_at = now() where i.trip_id = trip and i.revoked_at is null;
  delete from public.trip_view_links l where l.trip_id = trip;
end;
$$;

revoke execute on function public.create_view_link, public.revoke_view_link, public.view_trip from public, anon;
grant execute on function public.create_view_link, public.revoke_view_link to authenticated;
grant execute on function public.view_trip to anon, authenticated;
