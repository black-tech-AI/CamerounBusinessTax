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
