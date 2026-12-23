-- Meals someone marked as not needed. Follows the day, like stops do, when the trip moves.
create table public.skipped_meals (
  trip_id uuid not null references public.trips (id) on delete cascade,
  day_index integer not null check (day_index between 0 and 365),
  meal text not null check (meal in ('lunch', 'dinner')),
  primary key (trip_id, day_index, meal)
);
alter table public.skipped_meals enable row level security;
revoke all on public.skipped_meals from anon, authenticated;
grant select, insert, delete on public.skipped_meals to authenticated;
create policy "Members see skipped meals" on public.skipped_meals for select to authenticated using (private.is_member(trip_id));
create policy "Members skip meals" on public.skipped_meals for insert to authenticated with check (private.is_member(trip_id));
create policy "Members ask for meals again" on public.skipped_meals for delete to authenticated using (private.is_member(trip_id));
