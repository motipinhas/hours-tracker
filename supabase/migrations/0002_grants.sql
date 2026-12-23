-- Hours Tracker: give signed-in users access to the tables.
-- Newer Supabase projects don't grant this automatically for tables created in SQL.
-- Row-level security (from 0001) still limits every user to their own rows.
-- The anon (signed-out) role gets no access at all.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.

grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.clients,
  public.client_rates,
  public.projects,
  public.time_entries,
  public.settings,
  public.month_closes
to authenticated;

grant select on public.time_entries_priced to authenticated;

-- Tables added by future migrations get the same access automatically.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
