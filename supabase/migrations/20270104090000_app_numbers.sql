-- How people get on with the app, as counts only: no names, emails or trips. Who runs the app is not counted.
create function public.app_numbers()
returns table (step text, people integer, recent integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.app_owners o where o.user_id = (select auth.uid())) then
    raise exception 'Only for who runs the app' using errcode = '42501';
  end if;
  return query
  with person as (
    select u.id, u.created_at > now() - interval '7 days' as is_recent,
      greatest(
        u.last_sign_in_at,
        -- The app renews a sign-in while it is used.
        (select max(greatest(s.created_at, s.refreshed_at at time zone 'UTC')) from auth.sessions s where s.user_id = u.id)
      ) > u.created_at + interval '12 hours' as came_back
    from auth.users u where not exists (select 1 from private.app_owners o where o.user_id = u.id)
  ), did as (
    select p.is_recent, s.place, s.step, s.done from person p cross join lateral (values
      (1, 'joined', true),
      (2, 'trip', exists (select 1 from public.trip_members m where m.user_id = p.id)),
      (3, 'stops', exists (select 1 from public.trips t where t.owner_id = p.id and (select count(*) from public.items i where i.trip_id = t.id) >= 5)),
      (4, 'back', coalesce(p.came_back, false)),
      (5, 'bookings', exists (select 1 from public.trips t join public.bookings b on b.trip_id = t.id where t.owner_id = p.id)),
      (6, 'budget', exists (select 1 from public.trips t join public.expenses e on e.trip_id = t.id where t.owner_id = p.id)),
      (7, 'packing', exists (select 1 from public.trips t join public.packing_items i on i.trip_id = t.id where t.owner_id = p.id)),
      (8, 'together', exists (select 1 from public.trips t join public.trip_members m on m.trip_id = t.id where t.owner_id = p.id and m.user_id <> p.id)),
      (9, 'feedback', exists (select 1 from public.feedback f where f.user_id = p.id))
    ) s (place, step, done)
  )
  select d.step, (count(*) filter (where d.done))::int, (count(*) filter (where d.done and d.is_recent))::int
  from did d group by d.step, d.place order by d.place;
end;
$$;
revoke all on function public.app_numbers() from public, anon;
grant execute on function public.app_numbers() to authenticated;
