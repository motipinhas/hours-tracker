# Hours Tracker

A personal, mobile-first PWA for tracking consulting hours per client, with hourly rates
(including rate history), multiple currencies and monthly reports.

**Stack:** React + Vite + TypeScript + Tailwind · Supabase (Postgres + auth) · hosted on Vercel.

## Roadmap
| Milestone | Scope | Status |
|---|---|---|
| M0 | Project setup, schema, login, app shell | ✅ |
| M1 | Clients & rates, Clock In / Out | ✅ |
| M2 | Entries list, manual add / edit | ✅ |
| M3 | Monthly report, CSV / PDF export, month close | ✅ |
| M4 | PWA polish, rounding, settings | ✅ |
| M5 | Dashboard, reminders, currency conversion | |

## Setup

### 1. Supabase (free tier)
1. Create a project at https://supabase.com.
2. **SQL Editor → New query**: paste `supabase/migrations/0001_init.sql` and run it, then do the same
   with `0002_grants.sql` (gives signed-in users access to the tables) and `0003_rounding_mode.sql`
   (lets reports round up) and `0004_retainers.sql` (monthly retainers).
3. **Authentication → URL Configuration**: set *Site URL* to your Vercel URL and add
   `http://localhost:5173` to *Redirect URLs*.
4. Since only you use the app: after you sign in once, go to **Authentication → Sign In / Providers**
   and turn off *Allow new users to sign up*.
5. **Project Settings → API**: copy the *Project URL* and the *anon public* key.

### 2. Local development
```bash
cp .env.example .env   # fill in the two values
npm install
npm run dev
```

### 3. Deploy (Vercel)
Import the GitHub repo in Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as
environment variables, then deploy. On your phone, open the site and choose **Add to Home Screen**.

## Data model
- `clients`: name, currency, color, archived
- `client_rates`: hourly rate with `effective_from`, so a rate change never alters past entries
- `client_retainers`: fixed monthly fee from `start_month` to an optional `end_month`; covered months
  are billed at the fee instead of hourly
- `projects`: optional layer under a client
- `time_entries`: start / end (end empty = running), break, note, billable, locked.
  The database allows only one running timer at a time, and blocks edits to locked entries.
- `settings`: rounding, VAT %, default currency, timezone
- `month_closes`: months that are closed and locked
- `time_entries_priced` (view): each entry with its duration and the rate that applied that day
