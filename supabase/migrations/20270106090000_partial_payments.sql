-- A deposit pays only a part of a planned cost, so the rest stays planned. What was recorded before counts as paid in full.
alter table public.expenses add column settles boolean not null default true;
comment on column public.expenses.settles is 'Nothing more is to be paid for its stop or booking, whatever the amounts come to';

-- Another parameter makes another function, and calls without it would fit both.
drop function public.save_expense(uuid, uuid, text, text, bigint, date, uuid, jsonb, uuid, uuid);

-- The only way to write an expense, so its shares always add up to it. Saving the same id again replaces it.
create function public.save_expense(
  expense uuid, trip uuid, title text, category text, amount bigint, spent_on date, paid_by uuid, shares jsonb,
  item uuid default null, booking uuid default null,
  -- An older version of the app does not say, and then leaves it as it was.
  settles boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(trip) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;
  if (select coalesce(sum((s ->> 'share')::bigint), 0) from jsonb_array_elements(shares) s) <> save_expense.amount then
    raise exception 'The shares do not add up to the amount' using errcode = '23514';
  end if;
  insert into public.expenses as e (id, trip_id, title, category, amount, spent_on, paid_by, item_id, booking_id, settles)
  values (expense, trip, btrim(save_expense.title), save_expense.category, save_expense.amount, save_expense.spent_on, save_expense.paid_by, item, booking, coalesce(save_expense.settles, true))
  on conflict (id) do update set
    title = excluded.title, category = excluded.category, amount = excluded.amount, spent_on = excluded.spent_on,
    paid_by = excluded.paid_by, item_id = excluded.item_id, booking_id = excluded.booking_id, settles = coalesce(save_expense.settles, e.settles)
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
