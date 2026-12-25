-- Who runs the app. Added by hand, never from the app:
--   insert into private.app_owners (user_id) select id from auth.users where email = '…';
create table private.app_owners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  feedback_seen_at timestamptz not null default '-infinity'
);
alter table private.app_owners enable row level security;
revoke all on private.app_owners from public, anon, authenticated;
create index feedback_by_time on public.feedback (created_at desc);

-- How much is new, or null for everyone who does not run the app.
create function public.new_feedback_count() returns integer
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.feedback f where f.created_at > o.feedback_seen_at)
  from private.app_owners o where o.user_id = (select auth.uid());
$$;

create function public.read_feedback()
returns table (id uuid, message text, page text, device text, created_at timestamptz, name text, email text, is_new boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  seen timestamptz;
begin
  select o.feedback_seen_at into seen from private.app_owners o where o.user_id = (select auth.uid());
  if not found then
    raise exception 'Only for who runs the app' using errcode = '42501';
  end if;
  return query
    select f.id, f.message, f.page, f.device, f.created_at, p.display_name, u.email::text, f.created_at > seen
    from public.feedback f join public.profiles p on p.id = f.user_id join auth.users u on u.id = f.user_id
    order by f.created_at desc, f.id limit 200;
end;
$$;

-- Up to the newest one shown, so one that arrives meanwhile stays new.
create function public.mark_feedback_seen(up_to timestamptz) returns void
language sql security definer set search_path = '' as $$
  update private.app_owners set feedback_seen_at = greatest(feedback_seen_at, least(up_to, now())) where user_id = (select auth.uid());
$$;

revoke all on function public.new_feedback_count(), public.read_feedback(), public.mark_feedback_seen(timestamptz) from public, anon;
grant execute on function public.new_feedback_count(), public.read_feedback(), public.mark_feedback_seen(timestamptz) to authenticated;
