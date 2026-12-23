-- On the way to the airport or station there is no next stop to hold this.
alter table public.bookings
  add column transfer_mode text check (transfer_mode in ('walk', 'bike', 'metro', 'tram', 'bus', 'train', 'car', 'taxi', 'ferry', 'plane'));
comment on column public.bookings.transfer_mode is 'How you get from the last stop to where the journey leaves';
grant update (transfer_mode) on public.bookings to authenticated;
