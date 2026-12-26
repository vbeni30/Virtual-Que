-- Owners set up a business after magic-link sign-in, then manage its lines.
-- Language was already restricted to en or am. Type is now a fixed list.
-- A brand-new user cannot pass an "owner" policy yet, so the first business,
-- membership, and default line are created together in create_owned_business.

alter table public.businesses
  drop constraint if exists businesses_type_check;

alter table public.businesses
  add constraint businesses_type_check
  check (type in ('cafe', 'restaurant', 'clinic', 'bank', 'other'));

alter table public.businesses
  add column if not exists language text not null default 'en';

alter table public.businesses
  drop constraint if exists businesses_language_check;

alter table public.businesses
  add constraint businesses_language_check
  check (language in ('en', 'am'));

alter table public.queues
  add column if not exists sort_order integer not null default 0;

with ranked as (
  select
    id,
    (row_number() over (partition by business_id order by created_at, id) - 1) as ord
  from public.queues
)
update public.queues as queues
set sort_order = ranked.ord
from ranked
where queues.id = ranked.id;

create index if not exists queues_business_sort_idx
  on public.queues (business_id, sort_order, created_at);

create or replace function public.is_business_owner(p_business_id uuid)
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
      and role = 'owner'
  );
$$;

revoke all on function public.is_business_owner(uuid) from public, anon, authenticated, service_role;
grant execute on function public.is_business_owner(uuid) to authenticated, service_role;

create or replace function public.create_owned_business(
  p_name text,
  p_slug text,
  p_type text,
  p_language text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_business uuid;
  v_name text := btrim(p_name);
begin
  if v_user is null then
    raise exception 'not_allowed';
  end if;

  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not_allowed';
  end if;

  if exists (select 1 from public.members where user_id = v_user) then
    raise exception 'already_member';
  end if;

  if v_name is null or char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'bad_name';
  end if;

  if p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or char_length(p_slug) > 80 then
    raise exception 'bad_slug';
  end if;

  if p_type not in ('cafe', 'restaurant', 'clinic', 'bank', 'other') then
    raise exception 'bad_type';
  end if;

  if p_language not in ('en', 'am') then
    raise exception 'bad_language';
  end if;

  insert into public.businesses (name, slug, type, language)
  values (v_name, p_slug, p_type, p_language)
  returning id into v_business;

  insert into public.members (business_id, user_id, role)
  values (v_business, v_user, 'owner');

  insert into public.queues (business_id, name, is_open, sort_order)
  values (v_business, 'Main line', true, 0);

  return v_business;
end;
$$;

revoke all on function public.create_owned_business(text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.create_owned_business(text, text, text, text) to authenticated;

create or replace function public.queue_has_waiting(p_queue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tickets
    where queue_id = p_queue_id
      and status = 'waiting'
  );
$$;

revoke all on function public.queue_has_waiting(uuid) from public, anon, authenticated, service_role;
grant execute on function public.queue_has_waiting(uuid) to authenticated, service_role;

grant update, delete on public.businesses to authenticated;
grant insert, update, delete on public.queues to authenticated;

create policy businesses_update_owner on public.businesses
for update to authenticated
using (public.is_business_owner(id))
with check (public.is_business_owner(id));

create policy businesses_delete_owner on public.businesses
for delete to authenticated
using (public.is_business_owner(id));

create policy queues_insert_owner on public.queues
for insert to authenticated
with check (public.is_business_owner(business_id));

create policy queues_update_owner on public.queues
for update to authenticated
using (public.is_business_owner(business_id))
with check (public.is_business_owner(business_id));

create policy queues_delete_owner on public.queues
for delete to authenticated
using (
  public.is_business_owner(business_id)
  and not public.queue_has_waiting(id)
);

comment on policy businesses_update_owner on public.businesses is
  'Only an owner can update a business they own.';

comment on policy businesses_delete_owner on public.businesses is
  'Only an owner can delete a business they own.';

comment on policy queues_insert_owner on public.queues is
  'Only an owner can add a line to a business they own.';

comment on policy queues_update_owner on public.queues is
  'Only an owner can rename, reorder, or open and close a line they own.';

comment on policy queues_delete_owner on public.queues is
  'Only an owner can delete a line, and only when nobody is waiting in it.';
