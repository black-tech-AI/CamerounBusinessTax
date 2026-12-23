-- Mobile-money payment requests (Campay, demonstration environment: DECISIONS D53).
-- Same access model as 0001: only the Express API touches this table; RLS on, no policy for anon / authenticated.

create table if not exists public.payment_requests (
  owner_id           uuid not null,
  business_id        text not null,
  id                 text not null check (id ~ '^[A-Za-z0-9_-]{8,64}$'),
  operation_id       text not null,
  status             text not null check (status in ('PENDING', 'SUCCESSFUL', 'FAILED')),
  -- Campay's transaction reference; null until the prompt has been sent.
  provider_reference text,
  data               jsonb not null,
  primary key (owner_id, id),
  foreign key (owner_id, business_id, operation_id)
    references public.operations (owner_id, business_id, id) on delete cascade
);

-- One request in progress per sale: two taps can never send two prompts.
create unique index if not exists payment_requests_one_pending_idx
  on public.payment_requests (owner_id, business_id, operation_id) where status = 'PENDING';

-- The provider callback finds a request by Campay's reference.
create unique index if not exists payment_requests_provider_reference_idx
  on public.payment_requests (provider_reference) where provider_reference is not null;

create index if not exists payment_requests_operation_idx
  on public.payment_requests (owner_id, business_id, operation_id, ((data->>'createdAt')::bigint) desc);

alter table public.payment_requests enable row level security;
revoke all on public.payment_requests from anon, authenticated;
