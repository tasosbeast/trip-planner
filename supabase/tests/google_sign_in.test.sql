begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000009a', 'owner@example.test', 'made by whoever', '{"display_name": "Someone"}'),
  ('00000000-0000-0000-0000-00000000009b', 'other@example.test', 'kept', '{"display_name": "Other"}');
insert into auth.identities (provider_id, user_id, provider, identity_data) values
  ('00000000-0000-0000-0000-00000000009a', '00000000-0000-0000-0000-00000000009a', 'email', '{"email": "owner@example.test"}'),
  ('00000000-0000-0000-0000-00000000009b', '00000000-0000-0000-0000-00000000009b', 'email', '{"email": "other@example.test"}');
insert into auth.sessions (id, user_id) values
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000009a'), (gen_random_uuid(), '00000000-0000-0000-0000-00000000009b');
select is((select encrypted_password::text from auth.users where email = 'owner@example.test'), 'made by whoever', 'a password account is left alone');
select is((select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000009a'), 1, 'and stays signed in');

insert into auth.identities (provider_id, user_id, provider, identity_data) values
  ('google-1', '00000000-0000-0000-0000-00000000009a', 'google', '{"email": "owner@example.test"}');
select is((select encrypted_password::text from auth.users where email = 'owner@example.test'), null, 'proving the email with Google ends the old password');
select is((select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000009a'), 0, 'and signs out whoever was in');
select results_eq($$select provider::text from auth.identities where user_id = '00000000-0000-0000-0000-00000000009a'$$, array['google'], 'only Google opens it now');
select is((select encrypted_password::text from auth.users where email = 'other@example.test'), 'kept', 'nobody else is touched');
select is((select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000009b'), 1, 'nor signed out');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000009c', 'new@example.test', '{"full_name": " Nina Google ", "name": "Nina"}'),
  ('00000000-0000-0000-0000-00000000009d', 'nameless@example.test', '{"full_name": " "}');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000009c'), 'Nina Google', 'the name comes from Google');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000009d'), 'Traveller', 'or is a plain one');
select * from finish();
rollback;
