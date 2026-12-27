-- Hours Tracker: monthly retainers (a fixed fee per month, whatever the hours).
-- A month covered by a client's retainer is billed at the retainer amount;
-- months without one are billed hourly as before.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.

create table if not exists public.client_retainers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id       uuid not null references public.clients(id) on delete cascade,
  monthly_amount  numeric(12,2) not null check (monthly_amount >= 0),
  start_month     date not null check (extract(day from start_month) = 1),  -- first day of the first month
  end_month       date check (end_month is null or extract(day from end_month) = 1), -- first day of the last month (inclusive)
  created_at      timestamptz not null default now(),
  check (end_month is null or end_month >= start_month)
);

create index if not exists client_retainers_client on public.client_retainers (client_id, start_month);

alter table public.client_retainers enable row level security;

drop policy if exists "own retainers" on public.client_retainers;
create policy "own retainers" on public.client_retainers
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.client_retainers to authenticated;
