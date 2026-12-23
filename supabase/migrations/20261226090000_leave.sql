-- Private to each person: travel companions never see these.
create table public.leave_days (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day date not null,
  portion text not null default 'full' check (portion in ('full', 'half')),
  primary key (user_id, day)
);
create table public.leave_allowances (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  year integer not null check (year between 1900 and 2200),
  days numeric(4, 1) not null check (days between 0 and 366 and days * 2 = trunc(days * 2)),
  primary key (user_id, year)
);

alter table public.leave_days enable row level security;
alter table public.leave_allowances enable row level security;
revoke all on public.leave_days, public.leave_allowances from anon, authenticated;
grant select, insert, update, delete on public.leave_days, public.leave_allowances to authenticated;
create policy "Your own leave" on public.leave_days for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Your own allowance" on public.leave_allowances for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
