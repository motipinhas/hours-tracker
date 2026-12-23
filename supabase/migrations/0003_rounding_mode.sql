-- Hours Tracker: choose how entries are rounded in reports.
--   'nearest' : to the nearest step (e.g. 8 min -> 15, 52 min -> 45 with 15-min steps)
--   'up'      : always up to the next step (e.g. 8 min -> 15, 52 min -> 60)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.

alter table public.settings
  add column if not exists rounding_mode text not null default 'nearest';

alter table public.settings drop constraint if exists settings_rounding_mode_check;
alter table public.settings
  add constraint settings_rounding_mode_check check (rounding_mode in ('nearest', 'up'));
