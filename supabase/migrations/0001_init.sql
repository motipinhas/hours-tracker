-- Hours Tracker: initial schema
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Every table is owned by the signed-in user (user_id) and protected by row-level security.

-- ---------- clients ----------
create table public.clients (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  currency    char(3) not null default 'ILS',
  color       text not null default '#38bdf8',
  notes       text,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- client_rates (rate history) ----------
create table public.client_rates (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id       uuid not null references public.clients(id) on delete cascade,
  hourly_rate     numeric(12,2) not null check (hourly_rate >= 0),
  effective_from  date not null,
  created_at      timestamptz not null default now(),
  unique (client_id, effective_from)
);

-- ---------- projects (optional layer under a client) ----------
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id   uuid not null references public.clients(id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- time_entries ----------
create table public.time_entries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id      uuid not null references public.clients(id) on delete restrict,
  project_id     uuid references public.projects(id) on delete set null,
  start_at       timestamptz not null,
  end_at         timestamptz,                       -- null = timer is running
  break_minutes  integer not null default 0 check (break_minutes >= 0),
  description    text,
  billable       boolean not null default true,
  source         text not null default 'clock' check (source in ('clock', 'manual')),
  locked         boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (end_at is null or end_at > start_at)
);

-- Only one running timer per user.
create unique index time_entries_one_running
  on public.time_entries (user_id) where end_at is null;

create index time_entries_user_start on public.time_entries (user_id, start_at desc);

-- ---------- settings (one row per user) ----------
create table public.settings (
  user_id           uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  rounding_minutes  integer not null default 0 check (rounding_minutes in (0, 1, 5, 6, 10, 15, 30)),
  default_currency  char(3) not null default 'ILS',
  vat_percent       numeric(5,2) not null default 0,
  business_name     text,
  week_start        smallint not null default 0 check (week_start between 0 and 6), -- 0 = Sunday
  timezone          text not null default 'Asia/Jerusalem',
  updated_at        timestamptz not null default now()
);

-- ---------- month_closes ----------
create table public.month_closes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year        smallint not null,
  month       smallint not null check (month between 1 and 12),
  closed_at   timestamptz not null default now(),
  unique (user_id, year, month)
);

-- ---------- updated_at trigger ----------
create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger time_entries_touch before update on public.time_entries
  for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- ---------- locked entries cannot be changed ----------
create function public.guard_locked_entry() returns trigger
language plpgsql as $$
begin
  if old.locked and (tg_op = 'DELETE' or new.locked) then
    raise exception 'This entry is in a closed month and is locked';
  end if;
  return coalesce(new, old);
end $$;

create trigger time_entries_guard_locked before update or delete on public.time_entries
  for each row execute function public.guard_locked_entry();

-- ---------- row-level security ----------
alter table public.clients       enable row level security;
alter table public.client_rates  enable row level security;
alter table public.projects      enable row level security;
alter table public.time_entries  enable row level security;
alter table public.settings      enable row level security;
alter table public.month_closes  enable row level security;

create policy "own clients"      on public.clients      for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rates"        on public.client_rates for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own projects"     on public.projects     for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own entries"      on public.time_entries for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own settings"     on public.settings     for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own month closes" on public.month_closes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- rate lookup: the rate that applied on a given day ----------
create view public.time_entries_priced
with (security_invoker = true) as
select
  e.*,
  c.currency,
  r.hourly_rate,
  greatest(0, extract(epoch from (e.end_at - e.start_at)) / 60 - e.break_minutes) as minutes
from public.time_entries e
join public.clients c on c.id = e.client_id
left join lateral (
  select cr.hourly_rate
  from public.client_rates cr
  where cr.client_id = e.client_id
    and cr.effective_from <= (e.start_at at time zone coalesce(
      (select s.timezone from public.settings s where s.user_id = e.user_id), 'UTC'))::date
  order by cr.effective_from desc
  limit 1
) r on true;
