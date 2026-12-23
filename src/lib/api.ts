import { supabase } from './supabase'
import { DEFAULT_SETTINGS, type Client, type Settings, type TimeEntry } from './types'

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

// ---------- settings ----------
export async function getSettings(): Promise<Settings> {
  const row = check(await supabase.from('settings').select('*').maybeSingle())
  return { ...DEFAULT_SETTINGS, ...(row ?? {}) }
}

// ---------- clients ----------
export async function listClients(): Promise<Client[]> {
  const rows = check(await supabase.from('clients').select('*, client_rates(*)').order('name'))
  return (rows as Client[]).map((c) => ({
    ...c,
    client_rates: (c.client_rates ?? [])
      .map((r) => ({ ...r, hourly_rate: Number(r.hourly_rate) }))
      .sort((a, b) => b.effective_from.localeCompare(a.effective_from)),
  }))
}

export type ClientInput = Pick<Client, 'name' | 'currency' | 'color' | 'notes'>

export async function createClient(input: ClientInput): Promise<Client> {
  const row = check(await supabase.from('clients').insert(input).select('*').single())
  return { ...(row as Client), client_rates: [] }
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
