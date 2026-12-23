-- Invitations: whoever has the link can join, until it expires or is turned off.
create table public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- Only a hash is kept, so reading the table is not enough to join a trip.
  token_hash bytea not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  revoked_at timestamptz
);
create unique index one_open_invite_per_trip on public.trip_invites (trip_id) where revoked_at is null;

alter table public.trip_invites enable row level security;
revoke all on public.trip_invites from anon, authenticated;
grant select (trip_id, created_at, expires_at, revoked_at) on public.trip_invites to authenticated;
create policy "Owner sees invitations" on public.trip_invites for select to authenticated using (private.is_owner(trip_id));

create function private.hash_token(token text) returns bytea
language sql immutable set search_path = '' as $$ select sha256(convert_to(token, 'UTF8')) $$;

create function private.require_owner(trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(trip) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  -- One change to a trip's people at a time.
  perform 1 from public.trips t where t.id = trip for update;
end;
$$;

create function public.revoke_invite(trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner(trip);
  update public.trip_invites i set revoked_at = now() where i.trip_id = trip and i.revoked_at is null;
end;
$$;

-- Returns the secret part of the link, which cannot be shown again. Replaces any earlier link.
create function public.create_invite(trip uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  perform public.revoke_invite(trip);
  insert into public.trip_invites (trip_id, token_hash, created_by) values (trip, private.hash_token(token), auth.uid());
  return token;
end;
$$;

-- What someone with the link sees before joining. Nothing at all when it no longer works.
create function public.preview_invite(token text)
returns table (trip_id uuid, name text, start_date date, end_date date, invited_by text, joined boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.start_date, t.end_date, p.display_name, private.is_member(t.id)
  from public.trip_invites i
  join public.trips t on t.id = i.trip_id
  join public.profiles p on p.id = i.created_by
  where auth.uid() is not null and i.token_hash = private.hash_token(token)
    and i.revoked_at is null and i.expires_at > now();
$$;

create function public.join_trip(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to join a trip' using errcode = '42501';
  end if;
  select i.trip_id into trip from public.trip_invites i where i.token_hash = private.hash_token(token);
  perform 1 from public.trips t where t.id = trip for update;
  -- Checked after waiting for the lock, so a link that was just turned off does not slip through.
  perform 1 from public.trip_invites i
  where i.token_hash = private.hash_token(token) and i.revoked_at is null and i.expires_at > now();
  if not found then
    raise exception 'This invitation no longer works' using errcode = 'P0002';
  end if;
  insert into public.trip_members as m (trip_id, user_id, role) values (trip, auth.uid(), 'editor')
  on conflict (trip_id, user_id) do update set left_at = null where m.left_at is not null;
  return trip;
end;
$$;

create function public.leave_trip(trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.trip_members m set left_at = now()
  where m.trip_id = trip and m.user_id = auth.uid() and m.role <> 'owner' and m.left_at is null;
  if not found then
    raise exception 'You cannot leave this trip' using errcode = 'P0002';
  end if;
end;
$$;

-- Also turns off the link, or the person could walk straight back in.
create function public.remove_member(trip uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner(trip);
  update public.trip_members m set left_at = now()
  where m.trip_id = trip and m.user_id = member and m.role <> 'owner' and m.left_at is null;
  if not found then
    raise exception 'Person not found' using errcode = 'P0002';
  end if;
  update public.trip_invites i set revoked_at = now() where i.trip_id = trip and i.revoked_at is null;
end;
$$;

-- Live updates: tells open screens that something changed, never what. They reload through the usual access rules.
create function private.tell_trip() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
begin
  if tg_table_name = 'trips' then
    for trip in select c.id from changed c loop
      perform realtime.send('{}'::jsonb, 'changed', 'trip:' || trip, true);
    end loop;
  else
    for trip in select distinct c.trip_id from changed c loop
      perform realtime.send('{}'::jsonb, 'changed', 'trip:' || trip, true);
    end loop;
  end if;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['trips', 'items', 'bookings', 'booking_files', 'skipped_meals', 'trip_members'] loop
    execute format('create trigger tell_insert after insert on public.%I referencing new table as changed for each statement execute function private.tell_trip()', t);
    execute format('create trigger tell_update after update on public.%I referencing new table as changed for each statement execute function private.tell_trip()', t);
    execute format('create trigger tell_delete after delete on public.%I referencing old table as changed for each statement execute function private.tell_trip()', t);
  end loop;
end;
$$;

create policy "Members hear about changes" on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1 from public.trip_members m
      where 'trip:' || m.trip_id = (select realtime.topic()) and m.user_id = (select auth.uid()) and m.left_at is null
    )
  );

revoke execute on function private.hash_token, private.require_owner, private.tell_trip from public;
revoke execute on function public.create_invite, public.revoke_invite, public.preview_invite, public.join_trip, public.leave_trip, public.remove_member from public, anon;
grant execute on function public.create_invite, public.revoke_invite, public.preview_invite, public.join_trip, public.leave_trip, public.remove_member to authenticated;
