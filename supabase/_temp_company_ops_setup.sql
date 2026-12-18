-- ============================================================
-- MUNOLINK ADMIN — COMPANY OPS — SETUP
-- Paste this into the Supabase SQL editor and run it once.
-- Safe to re-run: every object is created with IF NOT EXISTS.
-- Run _temp_company_ops_seed.sql afterwards for sample data.
-- ============================================================

begin;

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------
create or replace function public.set_company_ops_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_company_ops_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where users.id = auth.uid()
      and users.role in ('super_admin', 'manager', 'finance')
  );
$$;

grant execute on function public.is_company_ops_user() to authenticated;

-- ------------------------------------------------------------
-- Partners
-- ------------------------------------------------------------
create table if not exists public.company_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text,
  email text,
  phone text,
  partner_type text not null default 'partner',
  stake_percent numeric,
  commission_percent numeric,
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.company_partners
  add column if not exists contact_person text,
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists partner_type text not null default 'partner',
  add column if not exists stake_percent numeric,
  add column if not exists commission_percent numeric,
  add column if not exists status text not null default 'active',
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Staff payments
-- ------------------------------------------------------------
create table if not exists public.staff_payments (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid,
  staff_name text not null,
  role text,
  payment_type text not null default 'salary',
  period text,
  amount numeric not null default 0,
  currency text not null default 'UGX',
  status text not null default 'pending',
  method text,
  paid_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.staff_payments
  add column if not exists staff_id uuid,
  add column if not exists role text,
  add column if not exists payment_type text not null default 'salary',
  add column if not exists period text,
  add column if not exists amount numeric not null default 0,
  add column if not exists currency text not null default 'UGX',
  add column if not exists status text not null default 'pending',
  add column if not exists method text,
  add column if not exists paid_at date,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Expenses
-- ------------------------------------------------------------
create table if not exists public.company_expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'other',
  amount numeric not null default 0,
  currency text not null default 'UGX',
  expense_date date not null default current_date,
  vendor text,
  payment_method text,
  status text not null default 'recorded',
  reference text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.company_expenses
  add column if not exists category text not null default 'other',
  add column if not exists amount numeric not null default 0,
  add column if not exists currency text not null default 'UGX',
  add column if not exists expense_date date not null default current_date,
  add column if not exists vendor text,
  add column if not exists payment_method text,
  add column if not exists status text not null default 'recorded',
  add column if not exists reference text,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Inventory items
-- ------------------------------------------------------------
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text,
  category text,
  unit text not null default 'pcs',
  quantity numeric not null default 0,
  reorder_level numeric not null default 0,
  unit_cost numeric not null default 0,
  currency text not null default 'UGX',
  location text,
  supplier text,
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.inventory_items
  add column if not exists sku text,
  add column if not exists category text,
  add column if not exists unit text not null default 'pcs',
  add column if not exists quantity numeric not null default 0,
  add column if not exists reorder_level numeric not null default 0,
  add column if not exists unit_cost numeric not null default 0,
  add column if not exists currency text not null default 'UGX',
  add column if not exists location text,
  add column if not exists supplier text,
  add column if not exists status text not null default 'active',
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Inventory movements
-- ------------------------------------------------------------
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  movement_type text not null default 'in',
  quantity numeric not null default 0,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);

alter table public.inventory_movements
  add column if not exists movement_type text not null default 'in',
  add column if not exists quantity numeric not null default 0,
  add column if not exists note text,
  add column if not exists created_by uuid,
  add column if not exists created_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Company properties / assets
-- ------------------------------------------------------------
create table if not exists public.company_properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  property_type text not null default 'other',
  location text,
  value numeric not null default 0,
  currency text not null default 'UGX',
  status text not null default 'active',
  acquisition_date date,
  custodian text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.company_properties
  add column if not exists property_type text not null default 'other',
  add column if not exists location text,
  add column if not exists value numeric not null default 0,
  add column if not exists currency text not null default 'UGX',
  add column if not exists status text not null default 'active',
  add column if not exists acquisition_date date,
  add column if not exists custodian text,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Daily operations log
-- ------------------------------------------------------------
create table if not exists public.ops_daily_logs (
  id uuid primary key default gen_random_uuid(),
  log_date date not null default current_date,
  title text not null,
  category text not null default 'general',
  summary text,
  staff text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ops_daily_logs
  add column if not exists log_date date not null default current_date,
  add column if not exists category text not null default 'general',
  add column if not exists summary text,
  add column if not exists staff text,
  add column if not exists status text not null default 'open',
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------
create index if not exists company_partners_status_idx on public.company_partners (status);
create index if not exists company_partners_created_idx on public.company_partners (created_at desc);

create index if not exists staff_payments_status_idx on public.staff_payments (status);
create index if not exists staff_payments_staff_idx on public.staff_payments (staff_id);
create index if not exists staff_payments_created_idx on public.staff_payments (created_at desc);

create index if not exists company_expenses_status_idx on public.company_expenses (status);
create index if not exists company_expenses_date_idx on public.company_expenses (expense_date desc);
create index if not exists company_expenses_created_idx on public.company_expenses (created_at desc);

create index if not exists inventory_items_status_idx on public.inventory_items (status);
create index if not exists inventory_items_created_idx on public.inventory_items (created_at desc);
create index if not exists inventory_movements_item_idx on public.inventory_movements (item_id);
create index if not exists inventory_movements_created_idx on public.inventory_movements (created_at desc);

create index if not exists company_properties_status_idx on public.company_properties (status);
create index if not exists company_properties_created_idx on public.company_properties (created_at desc);

create index if not exists ops_daily_logs_status_idx on public.ops_daily_logs (status);
create index if not exists ops_daily_logs_date_idx on public.ops_daily_logs (log_date desc);
create index if not exists ops_daily_logs_created_idx on public.ops_daily_logs (created_at desc);

-- ------------------------------------------------------------
-- updated_at triggers
-- ------------------------------------------------------------
drop trigger if exists company_partners_set_updated_at on public.company_partners;
create trigger company_partners_set_updated_at
  before update on public.company_partners
  for each row execute function public.set_company_ops_updated_at();

drop trigger if exists staff_payments_set_updated_at on public.staff_payments;
create trigger staff_payments_set_updated_at
  before update on public.staff_payments
  for each row execute function public.set_company_ops_updated_at();

drop trigger if exists company_expenses_set_updated_at on public.company_expenses;
create trigger company_expenses_set_updated_at
  before update on public.company_expenses
  for each row execute function public.set_company_ops_updated_at();

drop trigger if exists inventory_items_set_updated_at on public.inventory_items;
create trigger inventory_items_set_updated_at
  before update on public.inventory_items
  for each row execute function public.set_company_ops_updated_at();

drop trigger if exists company_properties_set_updated_at on public.company_properties;
create trigger company_properties_set_updated_at
  before update on public.company_properties
  for each row execute function public.set_company_ops_updated_at();

drop trigger if exists ops_daily_logs_set_updated_at on public.ops_daily_logs;
create trigger ops_daily_logs_set_updated_at
  before update on public.ops_daily_logs
  for each row execute function public.set_company_ops_updated_at();

-- ------------------------------------------------------------
-- Grants + row level security
-- ------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.company_partners,
  public.staff_payments,
  public.company_expenses,
  public.inventory_items,
  public.inventory_movements,
  public.company_properties,
  public.ops_daily_logs
to authenticated;

alter table public.company_partners enable row level security;
alter table public.staff_payments enable row level security;
alter table public.company_expenses enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.company_properties enable row level security;
alter table public.ops_daily_logs enable row level security;

drop policy if exists company_partners_ops_access on public.company_partners;
create policy company_partners_ops_access on public.company_partners
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

drop policy if exists staff_payments_ops_access on public.staff_payments;
create policy staff_payments_ops_access on public.staff_payments
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

drop policy if exists company_expenses_ops_access on public.company_expenses;
create policy company_expenses_ops_access on public.company_expenses
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

drop policy if exists inventory_items_ops_access on public.inventory_items;
create policy inventory_items_ops_access on public.inventory_items
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

drop policy if exists inventory_movements_ops_access on public.inventory_movements;
create policy inventory_movements_ops_access on public.inventory_movements
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

drop policy if exists company_properties_ops_access on public.company_properties;
create policy company_properties_ops_access on public.company_properties
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

drop policy if exists ops_daily_logs_ops_access on public.ops_daily_logs;
create policy ops_daily_logs_ops_access on public.ops_daily_logs
  for all to authenticated
  using (public.is_company_ops_user())
  with check (public.is_company_ops_user());

commit;
