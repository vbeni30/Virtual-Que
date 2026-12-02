-- Guests now sign in with Supabase anonymous auth, so auth.uid() is their id.
-- Tickets are inserted by the service role from a server action, not by the client.
-- Existing tickets have no auth user, so they are removed before guest_user_id is required.

drop trigger if exists tickets_broadcast on public.tickets;

drop function if exists public.join_queue(text, text, integer);
drop function if exists public.set_ticket_status(uuid, text);
drop function if exists public.get_ticket(text, text);
drop function if exists public.renumber_queue(uuid);
drop function if exists public.broadcast_ticket();

drop index if exists public.tickets_queue_status_position_idx;

delete from public.tickets;

alter table public.tickets
  drop column position;

alter table public.tickets
  drop constraint if exists tickets_secret_token_check;

alter table public.tickets
  alter column secret_token set default encode(extensions.gen_random_bytes(16), 'hex');

alter table public.tickets
  add column guest_user_id uuid references auth.users (id) on delete cascade;

alter table public.tickets
  alter column guest_user_id set not null;

alter table public.tickets
  alter column status drop default;

alter table public.tickets
  alter column status type text using status::text;

alter table public.tickets
  alter column status set default 'waiting';

alter table public.tickets
  drop constraint if exists tickets_status_check;

alter table public.tickets
  add constraint tickets_status_check
  check (status in ('waiting', 'notified', 'seated', 'no_show', 'left'));

drop type public.ticket_status;

alter table public.businesses
  alter column avg_service_minutes set default 10;

alter table public.members
  drop constraint members_pkey;

alter table public.members
  drop constraint if exists members_business_id_user_id_key;

alter table public.members
  drop column id;

alter table public.members
  add primary key (business_id, user_id);

alter table public.events
  drop constraint events_pkey;

alter table public.events
  drop column id;

alter table public.events
  add column id bigserial primary key;

create index tickets_queue_status_created_at_idx
  on public.tickets (queue_id, status, created_at);

-- ---------------------------------------------------------------------------
-- Position is computed, not stored. Security definer so a guest can count
-- earlier waiting tickets without being allowed to read those rows.
-- ---------------------------------------------------------------------------

create or replace function public.get_my_position(ticket_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_queue_id uuid;
  v_created_at timestamptz;
  v_owner uuid;
begin
  select tickets.queue_id, tickets.created_at, tickets.guest_user_id
  into v_queue_id, v_created_at, v_owner
  from public.tickets as tickets
  where tickets.id = get_my_position.ticket_id;

  if v_owner is null or v_owner is distinct from auth.uid() then
    raise exception 'not_allowed';
  end if;

  return (
    select count(*)::integer + 1
    from public.tickets as earlier
    where earlier.queue_id = v_queue_id
      and earlier.status = 'waiting'
      and earlier.created_at < v_created_at
  );
end;
$$;

revoke all on function public.get_my_position(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_my_position(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Ticket access. Business and queue reads stay public from the first migration.
-- ---------------------------------------------------------------------------

drop policy if exists tickets_staff_read on public.tickets;

revoke insert, delete on public.tickets from anon, authenticated;
grant select, update on public.tickets to authenticated;

create policy tickets_select_own on public.tickets
for select to authenticated
using (guest_user_id = auth.uid());

create policy tickets_select_staff on public.tickets
for select to authenticated
using (
  exists (
    select 1
    from public.queues
    where queues.id = tickets.queue_id
      and public.is_business_staff(queues.business_id)
  )
);

create policy tickets_update_staff on public.tickets
for update to authenticated
using (
  exists (
    select 1
    from public.queues
    where queues.id = tickets.queue_id
      and public.is_business_staff(queues.business_id)
  )
)
with check (
  exists (
    select 1
    from public.queues
    where queues.id = tickets.queue_id
      and public.is_business_staff(queues.business_id)
  )
);

comment on policy businesses_read on public.businesses is
  'Anyone can read businesses because the name and slug are public.';

comment on policy queues_read on public.queues is
  'Anyone can read queues because the name and open flag are public.';

comment on policy members_read_own on public.members is
  'A signed-in user can read only their own membership row.';

comment on policy tickets_select_own on public.tickets is
  'A guest can read only the ticket whose guest_user_id is their auth.uid().';

comment on policy tickets_select_staff on public.tickets is
  'An owner or host can read tickets in queues that belong to their business.';

comment on policy tickets_update_staff on public.tickets is
  'An owner or host can update tickets in their business, and cannot move one to another business.';

comment on policy events_staff_read on public.events is
  'An owner or host can read events for tickets in their business.';

comment on policy notify_channels_staff_read on public.notify_channels is
  'An owner or host can read notification channels for tickets in their business.';

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'tickets'
     ) then
    alter publication supabase_realtime add table public.tickets;
  end if;
end $$;
