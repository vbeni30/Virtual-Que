-- Guests manage their own notification channels; staff can read for support.

alter table public.notify_channels
  drop constraint if exists notify_channels_kind_check;

alter table public.notify_channels
  add constraint notify_channels_kind_check check (kind in ('push', 'telegram', 'sms'));

alter table public.notify_channels
  drop constraint if exists notify_channels_ticket_id_kind_key;

alter table public.notify_channels
  add constraint notify_channels_ticket_id_kind_key unique (ticket_id, kind);

grant insert, delete on public.notify_channels to authenticated;

create policy notify_channels_guest_select on public.notify_channels
for select to authenticated
using (
  exists (
    select 1
    from public.tickets
    where tickets.id = notify_channels.ticket_id
      and tickets.guest_user_id = auth.uid()
  )
);

create policy notify_channels_guest_insert on public.notify_channels
for insert to authenticated
with check (
  exists (
    select 1
    from public.tickets
    where tickets.id = notify_channels.ticket_id
      and tickets.guest_user_id = auth.uid()
  )
);

create policy notify_channels_guest_delete on public.notify_channels
for delete to authenticated
using (
  exists (
    select 1
    from public.tickets
    where tickets.id = notify_channels.ticket_id
      and tickets.guest_user_id = auth.uid()
  )
);

comment on policy notify_channels_guest_select on public.notify_channels is
  'A guest can read notify channels on their own ticket.';

comment on policy notify_channels_guest_insert on public.notify_channels is
  'A guest can register notify channels on their own ticket.';

comment on policy notify_channels_guest_delete on public.notify_channels is
  'A guest can remove notify channels from their own ticket.';