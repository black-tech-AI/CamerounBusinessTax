-- Back-office (web admin portal), stage A: administrator accounts, sessions and audit log.
-- Same access model as 0001: only the Express API (server-side connection) touches these tables.
-- RLS is enabled with NO policy for `anon` / `authenticated`, and their privileges are revoked.
-- Administrators are NOT entrepreneurs: they have no row in public.users (DECISIONS D46, D51).

create table if not exists public.admins (
  id                 uuid primary key references auth.users (id) on delete cascade,
  email              text not null unique check (email = lower(email) and length(email) <= 254),
  display_name       text not null check (length(display_name) between 1 and 100),
  role               text not null check (role in ('super_admin', 'support', 'fiscaliste')),
  status             text not null default 'ACTIVE' check (status in ('ACTIVE', 'DISABLED')),
  -- Second factor (TOTP). The secret is encrypted by the API (AES-256-GCM); never readable here.
  totp_secret_enc    text,
  totp_confirmed     boolean not null default false,
  last_totp_step     bigint not null default 0,
  attempts           jsonb not null default '{"failedAttempts":0,"lockedUntil":null}',
  created_by         uuid references public.admins (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Opaque session tokens: only their SHA-256 hash is stored. PENDING_2FA = password checked,
-- second factor still to give (or to enrol); ACTIVE = fully authenticated.
create table if not exists public.admin_sessions (
  token_hash    text primary key,
  admin_id      uuid not null references public.admins (id) on delete cascade,
  state         text not null check (state in ('PENDING_2FA', 'ACTIVE')),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null,
  ip            text
);
create index if not exists admin_sessions_admin_idx on public.admin_sessions (admin_id);
create index if not exists admin_sessions_expiry_idx on public.admin_sessions (expires_at);

-- Append-only journal of every administrator action (and failed attempts).
create table if not exists public.audit_log (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  admin_id     uuid,           -- no foreign key on purpose: the journal outlives the account
  admin_email  text,
  action       text not null,
  outcome      text not null check (outcome in ('SUCCESS', 'FAILURE')),
  status_code  integer,
  target_type  text,
  target_id    text,
  ip           text,
  details      jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc, id desc);
create index if not exists audit_log_admin_idx on public.audit_log (admin_id, at desc);

create or replace function public.audit_log_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

drop trigger if exists audit_log_no_update on public.audit_log;
create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();
drop trigger if exists audit_log_no_truncate on public.audit_log;
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.audit_log_immutable();

alter table public.admins         enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.audit_log      enable row level security;

revoke all on public.admins, public.admin_sessions, public.audit_log from anon, authenticated;
revoke all on function public.audit_log_immutable() from anon, authenticated;
