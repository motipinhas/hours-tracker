import type { ClientRate, ClientRetainer, TimeEntry } from './types'

/** Local date as YYYY-MM-DD (not UTC). */
export function localDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function startOfDay(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

/** Start of the week containing d. weekStart: 0 = Sunday … 6 = Saturday. */
export function startOfWeek(d: Date, weekStart: number): Date {
  const x = startOfDay(d)
  const diff = (x.getDay() - weekStart + 7) % 7
  x.setDate(x.getDate() - diff)
  return x
}

/** Worked milliseconds of an entry; a running entry counts up to `now`. */
export function entryMs(e: Pick<TimeEntry, 'start_at' | 'end_at' | 'break_minutes'>, now: Date): number {
  const end = e.end_at ? new Date(e.end_at).getTime() : now.getTime()
  const ms = end - new Date(e.start_at).getTime() - e.break_minutes * 60_000
  return Math.max(0, ms)
}

/** 3725000 -> "1:02:05" */
export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** 5400000 -> "1h 30m" */
export function formatHours(ms: number): string {
  const totalMin = Math.round(ms / 60_000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** The rate in effect on a given local date (YYYY-MM-DD), or null if none. */
export function rateOn(rates: ClientRate[], dateKey: string): ClientRate | null {
  let best: ClientRate | null = null
  for (const r of rates) {
    if (r.effective_from <= dateKey && (!best || r.effective_from > best.effective_from)) best = r
  }
  return best
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

/** "HH:MM" in local time. */
export function localTimeKey(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Local date "YYYY-MM-DD" + local time "HH:MM" -> Date. */
export function combineLocal(dateKey: string, timeKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  const [h, min] = timeKey.split(':').map(Number)
  return new Date(y, m - 1, d, h, min, 0, 0)
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

export function formatMonth(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function formatDayHeading(d: Date): string {
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

/** "2026-12" <-> first day of that month (local). */
export function monthFromParam(value: string | null): Date {
  const m = value?.match(/^(\d{4})-(\d{2})$/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : startOfMonth(new Date())
}

export function monthParam(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** "YYYY-MM-01" for the month containing d. */
export function monthStartKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

/** The retainer covering a month ("YYYY-MM-01"), or null. */
export function retainerFor(retainers: ClientRetainer[], monthKey: string): ClientRetainer | null {
  return retainers.find((r) => r.start_month <= monthKey && (r.end_month === null || r.end_month >= monthKey)) ?? null
}

/** "2026-12-01" -> "Dec 2026" */
export function formatMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}
