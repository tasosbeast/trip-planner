-- Someone who comes with Google has a name there, not in our own field.
create or replace function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(
    nullif(btrim(left(new.raw_user_meta_data ->> 'display_name', 60)), ''),
    nullif(btrim(left(new.raw_user_meta_data ->> 'full_name', 60)), ''),
    nullif(btrim(left(new.raw_user_meta_data ->> 'name', 60)), ''),
    'Traveller'));
  return new;
end;
$$;

-- An email is not confirmed when an account is made with a password, so anyone can make one with the email of someone else.
-- Google does prove whose email it is, and Supabase then opens the account that has it. From then on only that person may
-- open it: every older way in stops working, for a stranger who was waiting there. Their trips stay.
create function private.keep_proven_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update auth.users u set encrypted_password = null where u.id = new.user_id and u.encrypted_password is not null;
  delete from auth.identities i where i.user_id = new.user_id and i.id <> new.id;
  delete from auth.sessions s where s.user_id = new.user_id;
  return null;
end;
$$;
revoke execute on function private.keep_proven_owner from public;
create trigger keep_proven_owner after insert on auth.identities
  for each row when (new.provider not in ('email', 'phone')) execute function private.keep_proven_owner();
