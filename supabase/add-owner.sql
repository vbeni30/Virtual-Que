-- Add yourself as the owner of Buna House.
--
-- 1. Sign in once at /login. The magic link creates your user in auth.users.
-- 2. Replace the email below with that address.
-- 3. Run this in the Supabase SQL editor (local Studio is http://127.0.0.1:54323).

insert into public.members (business_id, user_id, role)
select
  'c0ffee00-0000-4000-8000-000000000001',
  users.id,
  'owner'
from auth.users as users
where users.email = 'you@example.com'
on conflict (business_id, user_id)
do update set role = excluded.role;
