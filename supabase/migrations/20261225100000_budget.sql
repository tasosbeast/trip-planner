alter table public.items add constraint items_id_trip unique (id, trip_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  category text not null check (category in ('stay', 'transport', 'food', 'sight', 'shopping', 'other')),
  amount bigint not null check (amount between 1 and 1000000000000),
  spent_on date not null,
  -- People who left keep their membership row, so history still names them.
  -- These links are checked at the end, so deleting a trip can remove both sides in any order.
  paid_by uuid not null,
  item_id uuid,
  booking_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, trip_id),
  foreign key (trip_id, paid_by) references public.trip_members (trip_id, user_id) deferrable initially deferred,
  foreign key (item_id, trip_id) references public.items (id, trip_id) on delete set null (item_id),
  foreign key (booking_id, trip_id) references public.bookings (id, trip_id) on delete set null (booking_id),
  constraint one_source check (item_id is null or booking_id is null)
);
comment on column public.expenses.amount is 'Integer minor units of the trip currency';
create index expenses_by_trip on public.expenses (trip_id, spent_on);
create index expenses_by_item on public.expenses (item_id) where item_id is not null;
create index expenses_by_booking on public.expenses (booking_id) where booking_id is not null;
create trigger touch_updated_at before update on public.expenses
  for each row execute function private.touch_updated_at();

create table public.expense_splits (
  expense_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null,
  share bigint not null check (share > 0),
  primary key (expense_id, user_id),
  foreign key (expense_id, trip_id) references public.expenses (id, trip_id) on delete cascade,
  foreign key (trip_id, user_id) references public.trip_members (trip_id, user_id) deferrable initially deferred
);

-- Money one person gave another outside the app. Nothing is transferred here.
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  from_user uuid not null,
  to_user uuid not null,
  amount bigint not null check (amount between 1 and 1000000000000),
  paid_on date not null,
  created_at timestamptz not null default now(),
  constraint two_people check (from_user <> to_user),
  foreign key (trip_id, from_user) references public.trip_members (trip_id, user_id) deferrable initially deferred,
  foreign key (trip_id, to_user) references public.trip_members (trip_id, user_id) deferrable initially deferred
);
create index settlements_by_trip on public.settlements (trip_id, paid_on);

-- The only way to write an expense, so its shares always add up to it. Saving the same id again replaces it.
create function public.save_expense(
  expense uuid, trip uuid, title text, category text, amount bigint, spent_on date, paid_by uuid, shares jsonb,
  item uuid default null, booking uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(trip) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  if (select coalesce(sum((s ->> 'share')::bigint), 0) from jsonb_array_elements(shares) s) <> save_expense.amount then
    raise exception 'The shares do not add up to the amount' using errcode = '23514';
  end if;
  insert into public.expenses as e (id, trip_id, title, category, amount, spent_on, paid_by, item_id, booking_id)
  values (expense, trip, btrim(save_expense.title), save_expense.category, save_expense.amount, save_expense.spent_on, save_expense.paid_by, item, booking)
  on conflict (id) do update set
    title = excluded.title, category = excluded.category, amount = excluded.amount, spent_on = excluded.spent_on,
    paid_by = excluded.paid_by, item_id = excluded.item_id, booking_id = excluded.booking_id
  where e.trip_id = trip;
  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  delete from public.expense_splits s where s.expense_id = expense;
  insert into public.expense_splits (expense_id, trip_id, user_id, share)
  select expense, trip, (s ->> 'user')::uuid, (s ->> 'share')::bigint from jsonb_array_elements(shares) s;
end;
$$;
revoke execute on function public.save_expense from public, anon;
grant execute on function public.save_expense to authenticated;

alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
revoke all on public.expenses, public.expense_splits, public.settlements from anon, authenticated;
grant select, delete on public.expenses to authenticated;
grant select on public.expense_splits to authenticated;
grant select, insert, delete on public.settlements to authenticated;

create policy "Members see expenses" on public.expenses for select to authenticated using (private.is_member(trip_id));
create policy "Members delete expenses" on public.expenses for delete to authenticated using (private.is_member(trip_id));
create policy "Members see shares" on public.expense_splits for select to authenticated using (private.is_member(trip_id));
create policy "Members see payments" on public.settlements for select to authenticated using (private.is_member(trip_id));
create policy "Members record payments" on public.settlements for insert to authenticated with check (private.is_member(trip_id));
create policy "Members delete payments" on public.settlements for delete to authenticated using (private.is_member(trip_id));

do $$
declare
  t text;
begin
  foreach t in array array['expenses', 'settlements'] loop
    execute format('create trigger tell_insert after insert on public.%I referencing new table as changed for each statement execute function private.tell_trip()', t);
    execute format('create trigger tell_update after update on public.%I referencing new table as changed for each statement execute function private.tell_trip()', t);
    execute format('create trigger tell_delete after delete on public.%I referencing old table as changed for each statement execute function private.tell_trip()', t);
  end loop;
end;
$$;
