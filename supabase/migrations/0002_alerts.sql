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
