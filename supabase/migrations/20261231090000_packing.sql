-- What to bring, and who brings it. null is nobody yet.
create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  assigned_to uuid,
  packed boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (trip_id, assigned_to) references public.trip_members (trip_id, user_id) on delete set null (assigned_to)
);
create index packing_items_by_trip on public.packing_items (trip_id, created_at);
create index packing_items_by_person on public.packing_items (trip_id, assigned_to) where assigned_to is not null;

alter table public.packing_items enable row level security;
revoke all on public.packing_items from anon, authenticated;
grant select, delete on public.packing_items to authenticated;
grant insert (id, trip_id, title, assigned_to, packed) on public.packing_items to authenticated;
-- A thing never moves to another trip.
grant update (title, assigned_to, packed) on public.packing_items to authenticated;
create policy "Members see the packing list" on public.packing_items for select to authenticated using (private.is_member(trip_id));
create policy "Members add to the packing list" on public.packing_items for insert to authenticated with check (private.is_member(trip_id));
create policy "Members change the packing list" on public.packing_items for update to authenticated
  using (private.is_member(trip_id)) with check (private.is_member(trip_id));
create policy "Members take things off the packing list" on public.packing_items for delete to authenticated using (private.is_member(trip_id));

create trigger tell_insert after insert on public.packing_items referencing new table as changed for each statement execute function private.tell_trip();
create trigger tell_update after update on public.packing_items referencing new table as changed for each statement execute function private.tell_trip();
create trigger tell_delete after delete on public.packing_items referencing old table as changed for each statement execute function private.tell_trip();
