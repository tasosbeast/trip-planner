-- Anyone can make an account, so one account cannot fill the free database or the file storage.
-- Far above what travellers need. What is on a trip counts for the owner of the trip.
-- The code LIMIT tells the app to show the message as it is.

create function private.limit_trips() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
  most integer := tg_argv[0]::integer;
begin
  for who in select distinct a.owner_id from added a order by 1 loop
    -- One at a time, so many requests at once cannot slip past together.
    perform pg_advisory_xact_lock(hashtextextended('trips:' || who, 0));
    if (select count(*) from public.trips t where t.owner_id = who) > most then
      raise exception 'You have % trips, the most one person can have. Delete one you no longer need.', most using errcode = 'LIMIT';
    end if;
  end loop;
  return null;
end;
$$;

-- Arguments: how many, and what they are called.
create function private.limit_per_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
  found bigint;
  most integer := tg_argv[0]::integer;
begin
  for who in select distinct t.owner_id from added a join public.trips t on t.id = a.trip_id order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended(tg_table_name || ':' || who, 0));
    execute format('select count(*) from public.%I r join public.trips t on t.id = r.trip_id where t.owner_id = $1', tg_table_name) into found using who;
    if found > most then
      raise exception 'There is no room for more %. The trips of one person can have % together.', tg_argv[1], most using errcode = 'LIMIT';
    end if;
  end loop;
  return null;
end;
$$;

create function private.limit_people() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  on_trip uuid;
begin
  for on_trip in select distinct a.trip_id from added a order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended('people:' || on_trip, 0));
    if (select count(*) from public.trip_members m where m.trip_id = on_trip) > 50 then
      raise exception 'This trip is full. It can have 50 people.' using errcode = 'LIMIT';
    end if;
  end loop;
  return null;
end;
$$;

create function private.limit_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid;
begin
  for who in select distinct a.user_id from added a order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended('leave:' || who, 0));
    if (select count(*) from public.leave_days d where d.user_id = who) > 2000 then
      raise exception 'There is no room for more days off. One person can have 2000.' using errcode = 'LIMIT';
    end if;
  end loop;
  return null;
end;
$$;

-- The storage service tries the row before the upload, and saves it with its size after.
create function private.limit_files() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  files bigint;
  bytes numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('files:' || new.owner_id, 0));
  select count(*), coalesce(sum((o.metadata ->> 'size')::numeric), 0) into files, bytes
  from storage.objects o where o.bucket_id = 'trip-files' and o.owner_id = new.owner_id;
  if files > 100 or bytes > 100 * 1024 * 1024 then
    raise exception 'You have no room for more files. One person can have 100 files, and 100 MB together.' using errcode = 'LIMIT';
  end if;
  return null;
end;
$$;

revoke all on function private.limit_trips(), private.limit_per_owner(), private.limit_people(), private.limit_leave(), private.limit_files() from public;

create trigger limit_trips after insert on public.trips referencing new table as added for each statement execute function private.limit_trips(50);
create trigger limit_people after insert on public.trip_members referencing new table as added for each statement execute function private.limit_people();
create trigger limit_leave after insert on public.leave_days referencing new table as added for each statement execute function private.limit_leave();
create trigger limit_rows after insert on public.items referencing new table as added for each statement execute function private.limit_per_owner(2000, 'stops');
create trigger limit_rows after insert on public.bookings referencing new table as added for each statement execute function private.limit_per_owner(500, 'stays and tickets');
create trigger limit_rows after insert on public.booking_files referencing new table as added for each statement execute function private.limit_per_owner(500, 'files');
create trigger limit_rows after insert on public.expenses referencing new table as added for each statement execute function private.limit_per_owner(2000, 'expenses');
create trigger limit_rows after insert on public.settlements referencing new table as added for each statement execute function private.limit_per_owner(1000, 'payments');
create trigger limit_rows after insert on public.packing_items referencing new table as added for each statement execute function private.limit_per_owner(2000, 'things to pack');
create trigger limit_rows after insert on public.trip_invites referencing new table as added for each statement execute function private.limit_per_owner(1000, 'invitations');
create trigger limit_trip_files after insert on storage.objects for each row
  when (new.bucket_id = 'trip-files' and new.owner_id is not null) execute function private.limit_files();
