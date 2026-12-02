-- Core queue schema for the guest join / host desk loop.
-- Guests never get a login. Their secret token is the only key to their ticket.
-- Staff read tickets through row-level security. Guests do not get a table grant;
-- they load one ticket through get_ticket and hear updates on a public broadcast
-- channel named with that same unguessable token.

create extension if not exists pgcrypto with schema extensions;

create type public.ticket_status as enum (
  'waiting',
  'notified',
  'seated',
  'no_show',
  'left'
);

create table public.businesses (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  type text not null default 'cafe' check (char_length(type) between 1 and 40),
  language text not null default 'en' check (language in ('en', 'am')),
  avg_service_minutes integer not null default 5 check (avg_service_minutes between 1 and 180),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default extensions.gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'host')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table public.queues (
  id uuid primary key default extensions.gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, name)
);

create table public.tickets (
  id uuid primary key default extensions.gen_random_uuid(),
  queue_id uuid not null references public.queues (id) on delete cascade,
  guest_name text not null check (char_length(guest_name) between 1 and 80),
  party_size integer not null default 1 check (party_size between 1 and 20),
  phone text,
  status public.ticket_status not null default 'waiting',
  position integer not null check (position > 0),
  secret_token text not null unique check (secret_token ~ '^[0-9a-f]{48}$'),
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  done_at timestamptz
);

create table public.notify_channels (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  kind text not null check (kind in ('push', 'telegram', 'sms')),
  endpoint jsonb not null,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default extensions.gen_random_uuid(),
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  type text not null check (char_length(type) between 1 and 40),
  at timestamptz not null default now()
);

create index tickets_queue_status_position_idx
  on public.tickets (queue_id, status, position);

create index members_user_id_idx on public.members (user_id);
create index queues_business_id_idx on public.queues (business_id);
create index events_ticket_id_idx on public.events (ticket_id);

alter table public.tickets replica identity full;

-- ---------------------------------------------------------------------------
-- Staff check used by policies. Security definer so the policy does not
-- recurse through row-level security on members.
-- ---------------------------------------------------------------------------

create or replace function public.is_business_staff(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members
    where business_id = p_business_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.renumber_queue(p_queue_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with ranked as (
    select
      id,
      row_number() over (order by created_at, id) as pos
    from public.tickets
    where queue_id = p_queue_id
      and status in ('waiting', 'notified')
  )
  update public.tickets as ticket
  set position = ranked.pos
  from ranked
  where ticket.id = ranked.id
    and ticket.position is distinct from ranked.pos;
$$;

create or replace function public.join_queue(
  p_slug text,
  p_guest_name text,
  p_party_size integer
)
returns public.tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_queue_id uuid;
  v_name text := btrim(p_guest_name);
  v_position integer;
  v_ticket public.tickets;
begin
  if v_name is null or char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'name_required';
  end if;

  if p_party_size is null or p_party_size < 1 or p_party_size > 20 then
    raise exception 'party_size';
  end if;

  select queues.id
  into v_queue_id
  from public.queues as queues
  join public.businesses as businesses on businesses.id = queues.business_id
  where businesses.slug = p_slug
    and queues.is_open
  order by queues.created_at
  limit 1
  for update of queues;

  if v_queue_id is null then
    raise exception 'queue_closed';
  end if;

  select coalesce(max(position), 0) + 1
  into v_position
  from public.tickets
  where queue_id = v_queue_id
    and status in ('waiting', 'notified');

  insert into public.tickets (
    queue_id,
    guest_name,
    party_size,
    status,
    position,
    secret_token
  )
  values (
    v_queue_id,
    v_name,
    p_party_size,
    'waiting',
    v_position,
    encode(extensions.gen_random_bytes(24), 'hex')
  )
  returning * into v_ticket;

  insert into public.events (ticket_id, type)
  values (v_ticket.id, 'joined');

  perform public.renumber_queue(v_queue_id);

  select *
  into v_ticket
  from public.tickets
  where id = v_ticket.id;

  return v_ticket;
end;
$$;

create or replace function public.set_ticket_status(
  p_ticket_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.tickets;
  v_next public.ticket_status;
begin
  if p_status not in ('notified', 'seated', 'no_show', 'left') then
    raise exception 'bad_transition';
  end if;

  select tickets.*
  into v_ticket
  from public.tickets as tickets
  join public.queues as queues on queues.id = tickets.queue_id
  where tickets.id = p_ticket_id
  for update of tickets, queues;

  if v_ticket.id is null then
    raise exception 'not_allowed';
  end if;

  if not public.is_business_staff(
    (select business_id from public.queues where id = v_ticket.queue_id)
  ) then
    raise exception 'not_allowed';
  end if;

  v_next := p_status::public.ticket_status;

  if v_ticket.status = 'waiting' and v_next not in ('notified', 'no_show', 'left') then
    raise exception 'bad_transition';
  elsif v_ticket.status = 'notified' and v_next not in ('seated', 'no_show', 'left') then
    raise exception 'bad_transition';
  elsif v_ticket.status in ('seated', 'no_show', 'left') then
    raise exception 'bad_transition';
  end if;

  update public.tickets
  set
    status = v_next,
    notified_at = case
      when v_next = 'notified' then now()
      else notified_at
    end,
    done_at = case
      when v_next in ('seated', 'no_show', 'left') then now()
      else done_at
    end
  where id = v_ticket.id;

  perform public.renumber_queue(v_ticket.queue_id);

  insert into public.events (ticket_id, type)
  values (v_ticket.id, p_status);
end;
$$;

create or replace function public.get_ticket(
  p_slug text,
  p_token text
)
returns table (
  guest_name text,
  party_size integer,
  status public.ticket_status,
  "position" integer,
  created_at timestamptz,
  notified_at timestamptz,
  done_at timestamptz,
  avg_service_minutes integer,
  business_name text,
  queue_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    tickets.guest_name,
    tickets.party_size,
    tickets.status,
    tickets."position",
    tickets.created_at,
    tickets.notified_at,
    tickets.done_at,
    businesses.avg_service_minutes,
    businesses.name,
    queues.name
  from public.tickets as tickets
  join public.queues as queues on queues.id = tickets.queue_id
  join public.businesses as businesses on businesses.id = queues.business_id
  where businesses.slug = p_slug
    and tickets.secret_token = p_token;
$$;

create or replace function public.broadcast_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    payload => jsonb_build_object(
      'status', new.status,
      'position', new.position,
      'notified_at', new.notified_at,
      'done_at', new.done_at
    ),
    event => 'ticket',
    topic => 'ticket:' || new.secret_token,
    private => false
  );
  return new;
end;
$$;

create trigger tickets_broadcast
after insert or update of status, position, notified_at, done_at
on public.tickets
for each row
execute function public.broadcast_ticket();

-- ---------------------------------------------------------------------------
-- Grants and row-level security
-- ---------------------------------------------------------------------------

alter table public.businesses enable row level security;
alter table public.members enable row level security;
alter table public.queues enable row level security;
alter table public.tickets enable row level security;
alter table public.notify_channels enable row level security;
alter table public.events enable row level security;

revoke all on public.businesses from anon, authenticated;
revoke all on public.members from anon, authenticated;
revoke all on public.queues from anon, authenticated;
revoke all on public.tickets from anon, authenticated;
revoke all on public.notify_channels from anon, authenticated;
revoke all on public.events from anon, authenticated;

grant select on public.businesses to anon, authenticated;
grant select on public.queues to anon, authenticated;
grant select on public.members to authenticated;
grant select on public.tickets to authenticated;
grant select on public.events to authenticated;
grant select on public.notify_channels to authenticated;

create policy businesses_read on public.businesses
for select to anon, authenticated
using (true);

create policy queues_read on public.queues
for select to anon, authenticated
using (true);

create policy members_read_own on public.members
for select to authenticated
using (user_id = auth.uid());

create policy tickets_staff_read on public.tickets
for select to authenticated
using (
  exists (
    select 1
    from public.queues
    where queues.id = tickets.queue_id
      and public.is_business_staff(queues.business_id)
  )
);

create policy events_staff_read on public.events
for select to authenticated
using (
  exists (
    select 1
    from public.tickets
    join public.queues on queues.id = tickets.queue_id
    where tickets.id = events.ticket_id
      and public.is_business_staff(queues.business_id)
  )
);

create policy notify_channels_staff_read on public.notify_channels
for select to authenticated
using (
  exists (
    select 1
    from public.tickets
    join public.queues on queues.id = tickets.queue_id
    where tickets.id = notify_channels.ticket_id
      and public.is_business_staff(queues.business_id)
  )
);

revoke all on function public.is_business_staff(uuid) from public, anon, authenticated, service_role;
revoke all on function public.renumber_queue(uuid) from public, anon, authenticated, service_role;
revoke all on function public.join_queue(text, text, integer) from public, anon, authenticated, service_role;
revoke all on function public.set_ticket_status(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.get_ticket(text, text) from public, anon, authenticated, service_role;
revoke all on function public.broadcast_ticket() from public, anon, authenticated, service_role;

grant execute on function public.is_business_staff(uuid) to authenticated, service_role;
grant execute on function public.join_queue(text, text, integer) to anon, authenticated, service_role;
grant execute on function public.get_ticket(text, text) to anon, authenticated, service_role;
grant execute on function public.set_ticket_status(uuid, text) to authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tickets;
  end if;
end $$;
