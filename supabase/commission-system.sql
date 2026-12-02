-- MachineSetu 5% deal-confirmation commission ledger
-- Run this migration in Supabase SQL Editor before deploying the backend.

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
  commission_rate numeric(5,4) not null default 0.05 check (commission_rate = 0.05),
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

alter table public.machine_deals enable row level security;

-- No anon/authenticated policies are intentionally added. The backend uses
-- the Supabase service-role key after validating requests and admin sessions.
