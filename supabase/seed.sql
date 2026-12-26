-- Local demo place. Guests sign in anonymously and are not seeded.

insert into public.businesses (
  id,
  name,
  slug,
  avg_service_minutes
) values (
  'c0ffee00-0000-4000-8000-000000000001',
  'Buna House',
  'buna-house',
  10
);

insert into public.queues (
  id,
  business_id,
  name,
  is_open
) values (
  'c0ffee00-0000-4000-8000-000000000002',
  'c0ffee00-0000-4000-8000-000000000001',
  'Counter',
  true
);
