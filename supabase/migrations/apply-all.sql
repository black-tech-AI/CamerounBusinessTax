-- À coller une seule fois dans Supabase > SQL Editor (remplace les tables de test incompatibles).
drop table if exists public.dsf_statements, public.alerts, public.operations, public.fiscal_years, public.businesses, public.customers, public.categories, public.credentials, public.users cascade;

-- Cameroun Business Tax: initial schema.
--
-- Access model: the mobile app NEVER talks to these tables. Only the Express API does, with a
-- server-side connection and after verifying the caller's Supabase access token. Row Level
-- Security is enabled on every table with NO policy for the `anon` and `authenticated` roles,
-- so that a leaked public key (or the Data API) can read or write nothing.
-- Each row belongs to an owner (`owner_id` = Supabase Auth user id); the API filters on it in
-- every query, and foreign keys keep a business, year or operation inside one owner.
--
-- Entities are stored as a `data` jsonb document next to their key columns (see DECISIONS D34):
-- keys, ownership, relations and the columns queried for filtering are real columns.

create table if not exists public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Server-only security data: recovery code hash and attempt counters. Never returned to the app.
create table if not exists public.credentials (
  user_id            uuid primary key references public.users (id) on delete cascade,
  recovery_code_hash text  not null,
  attempts           jsonb not null,
  recovery_attempts  jsonb not null,
  updated_at         timestamptz not null default now()
);

create table if not exists public.businesses (
  owner_id uuid not null references public.users (id) on delete cascade,
  id       text not null check (id ~ '^[A-Za-z0-9_-]{8,64}$'),
  data     jsonb not null,
  primary key (owner_id, id)
);

create table if not exists public.fiscal_years (
  owner_id    uuid not null,
  business_id text not null,
  id          text not null check (id ~ '^[A-Za-z0-9_-]{8,64}$'),
  data        jsonb not null,
  primary key (owner_id, id),
  foreign key (owner_id, business_id) references public.businesses (owner_id, id) on delete cascade
);
create index if not exists fiscal_years_business_idx on public.fiscal_years (owner_id, business_id);

create table if not exists public.operations (
  owner_id       uuid not null,
  business_id    text not null,
  id             text not null check (id ~ '^[A-Za-z0-9_-]{8,64}$'),
  fiscal_year_id text not null,
  data           jsonb not null,
  primary key (owner_id, business_id, id),
  foreign key (owner_id, business_id) references public.businesses (owner_id, id) on delete cascade,
  foreign key (owner_id, fiscal_year_id) references public.fiscal_years (owner_id, id) on delete cascade
);
create index if not exists operations_year_idx on public.operations (owner_id, business_id, fiscal_year_id);

create table if not exists public.categories (
  owner_id    uuid not null,
  business_id text not null,
  code        text not null,
  data        jsonb not null,
  primary key (owner_id, business_id, code),
  foreign key (owner_id, business_id) references public.businesses (owner_id, id) on delete cascade
);

create table if not exists public.customers (
  owner_id    uuid not null,
  business_id text not null,
  id          text not null,
  data        jsonb not null,
  primary key (owner_id, business_id, id),
  foreign key (owner_id, business_id) references public.businesses (owner_id, id) on delete cascade
);

alter table public.users        enable row level security;
alter table public.credentials  enable row level security;
alter table public.businesses   enable row level security;
alter table public.fiscal_years enable row level security;
alter table public.operations   enable row level security;
alter table public.categories   enable row level security;
alter table public.customers    enable row level security;

-- Belt and braces: the public roles get no table privileges at all.
revoke all on public.users, public.credentials, public.businesses, public.fiscal_years,
              public.operations, public.categories, public.customers
  from anon, authenticated;

-- Private buckets. Photos are sent with a signed upload URL issued by the API (5 MB, images only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

insert into storage.buckets (id, name, public)
values ('exports', 'exports', false)
on conflict (id) do update set public = false;

-- No storage.objects policy is created for anon/authenticated: with RLS on, everything is denied
-- for them. The API uses the service role and hands out short-lived signed URLs only.

-- Alerts found by the consistency checks (UC10/UC11), one set per fiscal year.
create table if not exists public.alerts (
  owner_id       uuid not null,
  business_id    text not null,
  fiscal_year_id text not null,
  id             text not null,
  data           jsonb not null,
  primary key (owner_id, fiscal_year_id, id),
  foreign key (owner_id, fiscal_year_id) references public.fiscal_years (owner_id, id) on delete cascade
);
create index if not exists alerts_year_idx on public.alerts (owner_id, business_id, fiscal_year_id);

alter table public.alerts enable row level security;
revoke all on public.alerts from anon, authenticated;

-- Preparatory DSF generated for a fiscal year (UC12): one per year, replaced when generated again.
create table if not exists public.dsf_statements (
  owner_id       uuid not null,
  business_id    text not null,
  fiscal_year_id text not null,
  data           jsonb not null,
  updated_at     timestamptz not null default now(),
  primary key (owner_id, fiscal_year_id),
  foreign key (owner_id, fiscal_year_id) references public.fiscal_years (owner_id, id) on delete cascade
);

alter table public.dsf_statements enable row level security;
revoke all on public.dsf_statements from anon, authenticated;

-- UC14: pull the operations changed since a cursor, ordered by (modifiedAt, id).
create index if not exists operations_changes_idx
  on public.operations (owner_id, business_id, ((data->>'modifiedAt')::bigint), id);

