-- MachineSetu account-linked owner dashboard
-- Run once in Supabase SQL Editor before deploying the matching backend.
alter table public.machines
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null;

alter table public.machine_deals
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null;

create index if not exists machines_owner_user_id_idx
  on public.machines (owner_user_id, created_at desc);

create index if not exists machine_deals_owner_user_id_requested_at_idx
  on public.machine_deals (owner_user_id, requested_at desc);

-- Existing listings are intentionally left unassigned.
-- Their owner can securely claim them from the app using the private owner key
-- saved when the listing was originally submitted.
