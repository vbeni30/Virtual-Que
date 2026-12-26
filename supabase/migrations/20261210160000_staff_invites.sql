-- Owners invite a host by email. The invitee is not an owner yet, so accepting
-- the invite happens in accept_invite. Owners still create and delete invites
-- through row level security.

create table public.invites (
  id uuid primary key default extensions.gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email text not null check (
    char_length(email) between 3 and 200
    and email = lower(email)
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  role text not null default 'host' check (role in ('owner', 'host')),
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{32,128}$'),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz
);

create index invites_business_idx on public.invites (business_id, accepted_at);

create unique index invites_open_email_idx
  on public.invites (business_id, email)
  where accepted_at is null;

alter table public.invites enable row level security;

revoke all on public.invites from anon, authenticated;
grant select, insert, delete on public.invites to authenticated;

create policy invites_select_owner on public.invites
for select to authenticated
using (public.is_business_owner(business_id));

create policy invites_insert_owner on public.invites
for insert to authenticated
with check (
  public.is_business_owner(business_id)
  and role in ('owner', 'host')
);

create policy invites_delete_owner on public.invites
for delete to authenticated
using (public.is_business_owner(business_id));

comment on policy invites_select_owner on public.invites is
  'Only an owner can read invites for a business they own.';

comment on policy invites_insert_owner on public.invites is
  'Only an owner can create an invite for a business they own.';

comment on policy invites_delete_owner on public.invites is
  'Only an owner can delete an invite for a business they own.';

create or replace function public.lookup_invite(p_token text)
returns table (
  email text,
  role text,
  business_name text,
  expires_at timestamptz,
  accepted_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select invites.email, invites.role, businesses.name, invites.expires_at, invites.accepted_at
  from public.invites as invites
  join public.businesses as businesses on businesses.id = invites.business_id
  where invites.token = p_token;
$$;

revoke all on function public.lookup_invite(text) from public, anon, authenticated, service_role;
grant execute on function public.lookup_invite(text) to anon, authenticated, service_role;

create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_invite public.invites%rowtype;
begin
  if v_user is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not_signed_in';
  end if;

  select lower(btrim(email)) into v_email
  from auth.users
  where id = v_user;

  select * into v_invite
  from public.invites
  where token = p_token;

  if not found then
    raise exception 'invalid_invite';
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'already_accepted';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'expired';
  end if;

  if v_email is null or lower(btrim(v_invite.email)) <> v_email then
    raise exception 'email_mismatch';
  end if;

  if v_invite.role not in ('owner', 'host') then
    raise exception 'invalid_invite';
  end if;

  insert into public.members (business_id, user_id, role)
  values (v_invite.business_id, v_user, v_invite.role)
  on conflict (business_id, user_id) do nothing;

  update public.invites
  set accepted_at = now()
  where id = v_invite.id
    and accepted_at is null;

  return v_invite.business_id;
end;
$$;

revoke all on function public.accept_invite(text) from public, anon, authenticated, service_role;
grant execute on function public.accept_invite(text) to authenticated, service_role;

create or replace function public.list_business_staff(p_business_id uuid)
returns table (
  user_id uuid,
  email text,
  role text
)
language sql
stable
security definer
set search_path = ''
as $$
  select members.user_id, users.email, members.role
  from public.members as members
  join auth.users as users on users.id = members.user_id
  where members.business_id = p_business_id
    and public.is_business_owner(p_business_id);
$$;

revoke all on function public.list_business_staff(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_business_staff(uuid) to authenticated, service_role;

create or replace function public.business_owner_count(p_business_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.members
  where business_id = p_business_id
    and role = 'owner';
$$;

revoke all on function public.business_owner_count(uuid) from public, anon, authenticated, service_role;
grant execute on function public.business_owner_count(uuid) to authenticated, service_role;

grant delete on public.members to authenticated;

create policy members_delete_owner on public.members
for delete to authenticated
using (
  public.is_business_owner(business_id)
  and (
    role <> 'owner'
    or public.business_owner_count(business_id) > 1
  )
);

comment on policy members_delete_owner on public.members is
  'An owner can remove a host, or another owner, but not the last owner.';
