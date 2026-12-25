-- Everyone can delete their own account. What friends owe each other stays right, but without the name.

-- A profile may now outlive its account, only as "Deleted account" on a trip of someone else.
-- The trigger below removes a profile with its account, as the link did.
alter table public.profiles drop constraint profiles_id_fkey;

create function private.forget_person() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
  nobody uuid;
begin
  update public.packing_items p set assigned_to = null where p.assigned_to = old.id;
  for trip in
    select m.trip_id from public.trip_members m
    join public.trips t on t.id = m.trip_id
    where m.user_id = old.id and t.owner_id <> old.id and (
      exists (select 1 from public.expenses e where e.trip_id = m.trip_id and e.paid_by = old.id)
      or exists (select 1 from public.expense_splits s where s.trip_id = m.trip_id and s.user_id = old.id)
      or exists (select 1 from public.settlements s where s.trip_id = m.trip_id and old.id in (s.from_user, s.to_user)))
  loop
    -- A new one for each trip, so nothing shows that it was the same person.
    nobody := gen_random_uuid();
    insert into public.profiles (id, display_name) values (nobody, 'Deleted account');
    update public.trip_members m set user_id = nobody, left_at = coalesce(m.left_at, now()) where m.trip_id = trip and m.user_id = old.id;
    update public.expenses e set paid_by = nobody where e.trip_id = trip and e.paid_by = old.id;
    update public.expense_splits s set user_id = nobody where s.trip_id = trip and s.user_id = old.id;
    update public.settlements s set from_user = nobody where s.trip_id = trip and s.from_user = old.id;
    update public.settlements s set to_user = nobody where s.trip_id = trip and s.to_user = old.id;
  end loop;
  -- Takes along days off, feedback, invites and the other memberships. Trips of their own stop it, so none is lost unasked.
  delete from public.profiles p where p.id = old.id;
  return old;
end;
$$;
revoke execute on function private.forget_person from public;
create trigger forget_person before delete on auth.users
  for each row execute function private.forget_person();

-- Such a profile has nobody left on a trip once that trip is deleted.
create function private.forget_nobody() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.profiles p using gone g
  where p.id = g.user_id
    and not exists (select 1 from auth.users u where u.id = p.id)
    and not exists (select 1 from public.trip_members m where m.user_id = p.id);
  return null;
end;
$$;
revoke execute on function private.forget_nobody from public;
create trigger forget_nobody after delete on public.trip_members
  referencing old table as gone for each statement execute function private.forget_nobody();

-- Files are only deleted through the storage service, which asks these. Leaving a trip does not keep you from your own files.
create policy "People open files they added" on storage.objects for select to authenticated
  using (bucket_id = 'trip-files' and owner_id = (select auth.uid())::text);
create policy "People delete files they added" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-files' and owner_id = (select auth.uid())::text);

create function private.files_of(person uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'trip-files' and (
    o.owner_id = person::text
    or split_part(o.name, '/', 1) in (select t.id::text from public.trips t where t.owner_id = person));
$$;
revoke execute on function private.files_of from public;

-- What goes with the account: files on your trips, and files you added to trips of others.
create function public.my_files() returns setof text
language sql stable security definer set search_path = '' as $$
  select private.files_of(auth.uid());
$$;
revoke execute on function public.my_files from public, anon;
grant execute on function public.my_files to authenticated;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
begin
  if person is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  -- Otherwise they would stay behind with nobody who can reach them.
  if exists (select 1 from private.files_of(person)) then
    raise exception 'Delete the files first' using errcode = 'P0001';
  end if;
  delete from public.trips t where t.owner_id = person;
  -- Names of files that were just deleted from trips of others.
  delete from public.booking_files f
  where f.trip_id in (select m.trip_id from public.trip_members m where m.user_id = person)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'trip-files' and o.name = f.path);
  delete from auth.users u where u.id = person;
end;
$$;
revoke execute on function public.delete_account from public, anon;
grant execute on function public.delete_account to authenticated;
