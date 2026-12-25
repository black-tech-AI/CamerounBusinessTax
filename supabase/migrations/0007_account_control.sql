-- Back-office actions on entrepreneur accounts (DECISIONS D55).
-- Same access model as 0001: only the Express API touches these tables; RLS on, no policy for anon / authenticated.

-- Suspension is a persistent administration decision, distinct from the temporary anti-brute-force lock
-- kept in `attempts`. It lives with the other server-only security data and is never touched by profile saves.
alter table public.credentials
  add column if not exists suspended_at   timestamptz,
  add column if not exists suspended_by   uuid,        -- administrator id (no foreign key: the trace outlives the admin)
  add column if not exists suspend_reason text check (suspend_reason is null or char_length(suspend_reason) <= 300);

-- Both or neither: a suspension always has its author and its reason.
alter table public.credentials drop constraint if exists credentials_suspension_complete;
alter table public.credentials add constraint credentials_suspension_complete
  check ((suspended_at is null and suspended_by is null and suspend_reason is null)
      or (suspended_at is not null and suspended_by is not null and suspend_reason is not null));

-- The last sign-in attempts of each account, for support. Kept short (the API prunes beyond 100 per user).
create table if not exists public.login_history (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.users (id) on delete cascade,
  at          timestamptz not null default now(),
  result      text not null check (result in ('SUCCESS', 'FAILURE', 'LOCKED', 'SUSPENDED')),
  ip          text check (ip is null or char_length(ip) <= 64),
  user_agent  text check (user_agent is null or char_length(user_agent) <= 200),
  app_version text check (app_version is null or char_length(app_version) <= 30)
);

create index if not exists login_history_user_idx on public.login_history (user_id, id desc);

alter table public.login_history enable row level security;
revoke all on public.login_history from anon, authenticated;
