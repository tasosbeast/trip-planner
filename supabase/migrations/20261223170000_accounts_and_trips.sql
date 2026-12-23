-- Helpers live outside the API-exposed schema.
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  start_date date not null,
  end_date date not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  budget bigint check (budget >= 0),
  cover_path text,
  owner_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trip_length check (end_date between start_date and start_date + 365)
);
comment on column public.trips.budget is 'Integer minor units of the trip currency';

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'editor')),
  joined_at timestamptz not null default now(),
  -- Kept after leaving so expense history still names the person.
  left_at timestamptz,
  primary key (trip_id, user_id)
);
create index trip_members_user on public.trip_members (user_id) where left_at is null;

-- Security definer avoids policies on trip_members querying themselves.
create function private.is_member(trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = trip and m.user_id = (select auth.uid()) and m.left_at is null
  );
$$;

create function private.is_owner(trip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t where t.id = trip and t.owner_id = (select auth.uid())
  );
$$;

create function private.shares_trip_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.trip_members mine
    join public.trip_members theirs using (trip_id)
    where mine.user_id = (select auth.uid()) and mine.left_at is null and theirs.user_id = other
  );
$$;

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(btrim(left(new.raw_user_meta_data ->> 'display_name', 60)), ''), 'Traveller'));
  return new;
end;
$$;
create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger touch_updated_at before update on public.trips
  for each row execute function private.touch_updated_at();

create function public.create_trip(name text, start_date date, end_date date, currency text, budget bigint default null)
returns public.trips
language plpgsql security definer set search_path = '' as $$
declare
  trip public.trips;
begin
  if auth.uid() is null then
    raise exception 'Sign in to create a trip' using errcode = '42501';
  end if;
  insert into public.trips (name, start_date, end_date, currency, budget, owner_id)
  values (btrim(create_trip.name), create_trip.start_date, create_trip.end_date, create_trip.currency, create_trip.budget, auth.uid())
  returning * into trip;
  insert into public.trip_members (trip_id, user_id, role) values (trip.id, auth.uid(), 'owner');
  return trip;
end;
$$;

revoke execute on all functions in schema private from public;
grant execute on function private.is_member, private.is_owner, private.shares_trip_with to authenticated;
revoke execute on function public.create_trip from public, anon;
grant execute on function public.create_trip to authenticated;

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

-- Explicit, so the result is the same whatever a project's default grants are.
revoke all on public.profiles, public.trips, public.trip_members from anon, authenticated;
grant select on public.profiles, public.trips, public.trip_members to authenticated;
grant update (display_name, country_code) on public.profiles to authenticated;
grant update (name, start_date, end_date, currency, budget, cover_path) on public.trips to authenticated;
grant delete on public.trips to authenticated;

create policy "See yourself and people you travel with" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_trip_with(id));
create policy "Change your own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Members see the trip" on public.trips for select to authenticated using (private.is_member(id));
create policy "Members change the trip" on public.trips for update to authenticated
  using (private.is_member(id)) with check (private.is_member(id));
create policy "Owner deletes the trip" on public.trips for delete to authenticated using (private.is_owner(id));
create policy "Members see who is on the trip" on public.trip_members for select to authenticated
  using (private.is_member(trip_id));
