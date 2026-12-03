-- MachineSetu 10% deal-confirmation commission ledger
-- Run once in Supabase SQL Editor before deploying the 10% backend.
create extension if not exists pgcrypto;

create table if not exists public.machine_deals (
  id uuid primary key default gen_random_uuid(),
  machine_id text not null,
  machine_title text not null,
  owner_name text not null,
  owner_phone text not null,
  customer_name text not null,
  customer_phone text not null,
  machine_rate numeric(12,2) not null check (machine_rate > 0),
  rate_type text not null check (rate_type in ('day','week','month')),
  rental_units integer not null check (rental_units between 1 and 365),
  estimated_amount numeric(12,2) not null check (estimated_amount > 0),
  confirmed_amount numeric(12,2),
  owner_commission_accepted boolean not null default false,
  commission_rate numeric(5,4) not null default 0.10,
  commission_amount numeric(12,2),
  status text not null default 'requested' check (status in ('requested','confirmed','cancelled')),
  commission_status text not null default 'due' check (commission_status in ('due','paid')),
  requested_at timestamptz not null default now(),
  confirmed_at timestamptz,
  commission_paid_at timestamptz,
  admin_note text
);

create index if not exists machine_deals_status_requested_at_idx
  on public.machine_deals (status, requested_at desc);
create index if not exists machine_deals_commission_status_idx
  on public.machine_deals (commission_status, confirmed_at desc);

-- Preserve historical 5% deals; new deal requests use 10%.
alter table public.machine_deals
  alter column commission_rate set default 0.10;
alter table public.machine_deals
  drop constraint if exists machine_deals_commission_rate_check;
alter table public.machine_deals
  add constraint machine_deals_commission_rate_check
  check (commission_rate in (0.05, 0.10));

alter table public.machine_deals enable row level security;
-- No anon/authenticated policies: backend uses the service-role key.
