import { supabase } from './supabase'
import { DEFAULT_SETTINGS, type Client, type Settings, type TimeEntry } from './types'

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

// ---------- settings ----------
export async function getSettings(): Promise<Settings> {
  const row = check(await supabase.from('settings').select('*').maybeSingle())
  const s = { ...DEFAULT_SETTINGS, ...(row ?? {}) }
  // numeric columns arrive as strings ("18.00")
  return { ...s, vat_percent: Number(s.vat_percent), rounding_minutes: Number(s.rounding_minutes) }
}

// ---------- clients ----------
/** False until migration 0004 (retainers) has been run in Supabase. */
export let retainersAvailable = true

export async function listClients(): Promise<Client[]> {
  let res = await supabase.from('clients').select('*, client_rates(*), client_retainers(*)').order('name')
  if (res.error && /client_retainers/.test(res.error.message)) {
    retainersAvailable = false
    res = await supabase.from('clients').select('*, client_rates(*)').order('name')
  } else if (!res.error) {
    retainersAvailable = true
  }
  const rows = check(res) as Client[]
  return rows.map((c) => ({
    ...c,
    client_rates: (c.client_rates ?? [])
      .map((r) => ({ ...r, hourly_rate: Number(r.hourly_rate) }))
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from)),
    client_retainers: (c.client_retainers ?? [])
      .map((r) => ({ ...r, monthly_amount: Number(r.monthly_amount) }))
      .sort((a, b) => b.start_month.localeCompare(a.start_month)),
  }))
}

export type ClientInput = Pick<Client, 'name' | 'currency' | 'color' | 'notes'>

export async function createClient(input: ClientInput): Promise<Client> {
  const row = check(await supabase.from('clients').insert(input).select('*').single())
  return { ...(row as Client), client_rates: [], client_retainers: [] }
}

export async function updateClient(id: string, patch: Partial<ClientInput & { archived: boolean }>) {
  check(await supabase.from('clients').update(patch).eq('id', id))
}

export async function addRate(clientId: string, hourlyRate: number, effectiveFrom: string) {
  check(
    await supabase
      .from('client_rates')
      .insert({ client_id: clientId, hourly_rate: hourlyRate, effective_from: effectiveFrom }),
  )
}

export async function deleteRate(id: string) {
  check(await supabase.from('client_rates').delete().eq('id', id))
}

// ---------- retainers ----------
export async function addRetainer(clientId: string, monthlyAmount: number, startMonth: string, endMonth: string | null) {
  check(
    await supabase.from('client_retainers').insert({
      client_id: clientId,
      monthly_amount: monthlyAmount,
      start_month: startMonth,
      end_month: endMonth,
    }),
  )
}

export async function setRetainerEnd(id: string, endMonth: string | null) {
  check(await supabase.from('client_retainers').update({ end_month: endMonth }).eq('id', id))
}

export async function deleteRetainer(id: string) {
  check(await supabase.from('client_retainers').delete().eq('id', id))
}

// ---------- time entries ----------
export async function getRunningEntry(): Promise<TimeEntry | null> {
  return check(await supabase.from('time_entries').select('*').is('end_at', null).maybeSingle())
}

export async function listEntriesSince(since: Date): Promise<TimeEntry[]> {
  return check(
    await supabase
      .from('time_entries')
      .select('*')
      .gte('start_at', since.toISOString())
      .order('start_at', { ascending: false }),
  ) as TimeEntry[]
}

export async function clockIn(clientId: string, description?: string): Promise<TimeEntry> {
  return check(
    await supabase
      .from('time_entries')
      .insert({
        client_id: clientId,
        start_at: new Date().toISOString(),
        source: 'clock',
        description: description || null,
      })
      .select('*')
      .single(),
  ) as TimeEntry
}

export async function clockOut(entryId: string, description: string | null): Promise<TimeEntry> {
  return check(
    await supabase
      .from('time_entries')
      .update({ end_at: new Date().toISOString(), description: description || null })
      .eq('id', entryId)
      .select('*')
      .single(),
  ) as TimeEntry
}

export async function updateRunningNote(entryId: string, description: string) {
  check(await supabase.from('time_entries').update({ description: description || null }).eq('id', entryId))
}

export async function deleteEntry(entryId: string) {
  check(await supabase.from('time_entries').delete().eq('id', entryId))
}

export async function listEntriesBetween(from: Date, to: Date): Promise<TimeEntry[]> {
  return check(
    await supabase
      .from('time_entries')
      .select('*')
      .gte('start_at', from.toISOString())
      .lt('start_at', to.toISOString())
      .order('start_at', { ascending: false }),
  ) as TimeEntry[]
}

export async function getEntry(id: string): Promise<TimeEntry | null> {
  return check(await supabase.from('time_entries').select('*').eq('id', id).maybeSingle())
}

export type EntryInput = Pick<
  TimeEntry,
  'client_id' | 'start_at' | 'end_at' | 'break_minutes' | 'description' | 'billable'
>

export async function createEntry(input: EntryInput) {
  check(await supabase.from('time_entries').insert({ ...input, source: 'manual' }))
}

export async function updateEntry(id: string, patch: Partial<EntryInput>) {
  check(await supabase.from('time_entries').update(patch).eq('id', id))
}

// ---------- month close ----------
export async function isMonthClosed(year: number, month: number): Promise<boolean> {
  const row = check(
    await supabase.from('month_closes').select('id').eq('year', year).eq('month', month).maybeSingle(),
  )
  return row !== null
}

/** Lock every finished entry that starts in [from, to) and mark the month closed. */
export async function closeMonth(year: number, month: number, from: Date, to: Date) {
  check(
    await supabase
      .from('time_entries')
      .update({ locked: true })
      .eq('locked', false)
      .gte('start_at', from.toISOString())
      .lt('start_at', to.toISOString()),
  )
  check(await supabase.from('month_closes').insert({ year, month }))
}

export async function reopenMonth(year: number, month: number, from: Date, to: Date) {
  check(await supabase.from('month_closes').delete().eq('year', year).eq('month', month))
  check(
    await supabase
      .from('time_entries')
      .update({ locked: false })
      .eq('locked', true)
      .gte('start_at', from.toISOString())
      .lt('start_at', to.toISOString()),
  )
}

export async function saveSettings(patch: Partial<Settings>) {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  if (!userId) throw new Error('Not signed in')
  let res = await supabase.from('settings').upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' })
  if (res.error?.message.includes('rounding_mode') && patch.rounding_mode !== 'up') {
    // Database not updated yet (migration 0003), but "nearest" is its built-in behaviour: save without it.
    const { rounding_mode: _ignored, ...rest } = patch
    res = await supabase.from('settings').upsert({ user_id: userId, ...rest }, { onConflict: 'user_id' })
  }
  if (res.error?.message.includes('rounding_mode')) {
    throw new Error(
      'Rounding up needs a small database update. In Supabase, run supabase/migrations/0003_rounding_mode.sql in the SQL Editor, then save again.',
    )
  }
  check(res)
}

// ---------- backup ----------
const BACKUP_TABLES = ['settings', 'clients', 'client_rates', 'client_retainers', 'projects', 'time_entries', 'month_closes'] as const

/** Everything you have stored, as one JSON document. */
export async function exportAll(): Promise<string> {
  const tables: Record<string, unknown[]> = {}
  for (const t of BACKUP_TABLES) {
    if (t === 'client_retainers' && !retainersAvailable) continue
    tables[t] = check(await supabase.from(t).select('*')) as unknown[]
  }
  return JSON.stringify({ app: 'hours-tracker', version: 1, exported_at: new Date().toISOString(), tables }, null, 2)
}
