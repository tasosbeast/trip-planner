-- Read back defensively by the app, so the shape is only roughly held here.
alter table public.items
  add column opening_hours jsonb check (
    opening_hours is null
    or (jsonb_typeof(opening_hours) = 'object' and jsonb_typeof(opening_hours -> 'week') = 'array' and pg_column_size(opening_hours) <= 8000)
  );
comment on column public.items.opening_hours is 'Weekly hours, Monday first. checkedOn is null until somebody on the trip confirms them';
grant update (opening_hours) on public.items to authenticated;
