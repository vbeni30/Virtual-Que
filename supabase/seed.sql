-- Local demo only. Do not run this against a hosted Supabase project.
-- Staff login: host@example.com / host-demo-pass
-- Guest line: /q/buna-house

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  email_change_token_current,
  recovery_token,
  reauthentication_token
) values (
  '00000000-0000-0000-0000-000000000000',
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0001',
  'authenticated',
  'authenticated',
  'host@example.com',
  extensions.crypt('host-demo-pass', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"name":"Buna Host"}',
  now(),
  now(),
  '',
  '',
  '',
  '',
  '',
  ''
);

insert into auth.identities (
  id,
  user_id,
  provider_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
) values (
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0001',
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0001',
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0001',
  jsonb_build_object(
    'sub', 'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0001',
    'email', 'host@example.com',
    'email_verified', true,
    'phone_verified', false
  ),
  'email',
  now(),
  now(),
  now()
);

insert into public.businesses (
  id,
  name,
  slug,
  type,
  language,
  avg_service_minutes
) values (
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0002',
  'Buna House',
  'buna-house',
  'cafe',
  'en',
  5
);

insert into public.members (business_id, user_id, role) values (
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0002',
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0001',
  'owner'
);

insert into public.queues (id, business_id, name, is_open) values (
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0003',
  'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0002',
  'Counter',
  true
);

insert into public.tickets (
  id,
  queue_id,
  guest_name,
  party_size,
  status,
  position,
  secret_token,
  created_at
) values
  (
    'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0011',
    'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0003',
    'Sara',
    2,
    'waiting',
    1,
    '7f3c9a2e1b8d4f6a0c5e7d9b1a3c5e7f9b1d3f5a7c9e1b3d',
    now() - interval '6 minutes'
  ),
  (
    'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0012',
    'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0003',
    'Dawit',
    1,
    'waiting',
    2,
    'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718',
    now() - interval '2 minutes'
  );

insert into public.events (ticket_id, type, at) values
  (
    'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0011',
    'joined',
    now() - interval '6 minutes'
  ),
  (
    'b7a1e5c0-4e2a-4c1d-9f3a-6d8e2b1a0012',
    'joined',
    now() - interval '2 minutes'
  );
