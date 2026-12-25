-- What people write about the app. Nobody can read it from the app: scripts/feedback.mjs shows it to whoever runs the project.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  page text not null check (char_length(page) <= 50),
  device text not null check (char_length(device) <= 300),
  created_at timestamptz not null default now()
);
create index feedback_by_person on public.feedback (user_id, created_at);

-- Anyone can make an account, so nobody can fill the database.
create function private.may_send_feedback() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 20 from public.feedback f
  where f.user_id = (select auth.uid()) and f.created_at > now() - interval '1 day';
$$;
revoke all on function private.may_send_feedback() from public;
grant execute on function private.may_send_feedback() to authenticated;

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant insert (message, page, device) on public.feedback to authenticated;
create policy "People send feedback as themselves" on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and private.may_send_feedback());
