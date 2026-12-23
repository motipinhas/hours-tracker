import { localDateKey, rateOn } from './time'
import type { Client, RoundingMode, Settings, TimeEntry } from './types'

export type ReportLine = {
  entry: TimeEntry
  minutes: number // after break and rounding
  rate: number | null
  amount: number // 0 when non-billable or unpriced
}

export type ClientReport = {
  client: Client
  lines: ReportLine[]
  billableMinutes: number
  nonBillableMinutes: number
  unpricedMinutes: number // billable minutes with no rate on that day
  amount: number
  rates: number[] // distinct rates used, for display
}

export type CurrencyTotal = {
  currency: string
  billableMinutes: number
  amount: number
  vat: number
  total: number
}

export type MonthReport = {
  clients: ClientReport[]
  totals: CurrencyTotal[]
  totalMinutes: number
  runningCount: number // timers still running: left out of the report
}

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * Net minutes of a finished entry, rounded to steps of `rounding` minutes (0 = exact).
 * 'up' first drops stray seconds (60m 20s counts as 60m), then goes up to the next step.
 */
export function billedMinutes(e: TimeEntry, rounding: number, mode: RoundingMode = 'nearest'): number {
  if (!e.end_at) return 0
  const raw = (new Date(e.end_at).getTime() - new Date(e.start_at).getTime()) / 60_000 - e.break_minutes
  const minutes = Math.max(0, raw)
  if (rounding <= 0) return Math.round(minutes * 100) / 100
  if (mode === 'up') return Math.ceil(Math.round(minutes) / rounding) * rounding
  return Math.round(minutes / rounding) * rounding
}

export function buildReport(entries: TimeEntry[], clients: Client[], settings: Settings): MonthReport {
  const byId = new Map(clients.map((c) => [c.id, c]))
  const reports = new Map<string, ClientReport>()
  let runningCount = 0

  // Oldest first reads naturally in a report.
  const sorted = [...entries].sort((a, b) => a.start_at.localeCompare(b.start_at))
  for (const e of sorted) {
    if (!e.end_at) {
      runningCount++
      continue
    }
    const client = byId.get(e.client_id)
    if (!client) continue
    let r = reports.get(client.id)
    if (!r) {
      r = { client, lines: [], billableMinutes: 0, nonBillableMinutes: 0, unpricedMinutes: 0, amount: 0, rates: [] }
      reports.set(client.id, r)
    }
    const minutes = billedMinutes(e, settings.rounding_minutes, settings.rounding_mode)
    const rate = rateOn(client.client_rates, localDateKey(new Date(e.start_at)))?.hourly_rate ?? null
    const amount = e.billable && rate !== null ? (minutes / 60) * rate : 0
    r.lines.push({ entry: e, minutes, rate, amount })
    if (!e.billable) r.nonBillableMinutes += minutes
    else {
      r.billableMinutes += minutes
      if (rate === null) r.unpricedMinutes += minutes
      else if (!r.rates.includes(rate)) r.rates.push(rate)
    }
    r.amount += amount
  }

  const clientReports = [...reports.values()]
    .map((r) => ({ ...r, amount: round2(r.amount) }))
    .sort((a, b) => a.client.name.localeCompare(b.client.name))

  const totalsMap = new Map<string, CurrencyTotal>()
  for (const r of clientReports) {
    const t = totalsMap.get(r.client.currency) ?? {
      currency: r.client.currency,
      billableMinutes: 0,
      amount: 0,
      vat: 0,
      total: 0,
    }
    t.billableMinutes += r.billableMinutes
    t.amount = round2(t.amount + r.amount)
    totalsMap.set(t.currency, t)
  }
  const totals = [...totalsMap.values()].map((t) => {
    const vat = round2((t.amount * settings.vat_percent) / 100)
    return { ...t, vat, total: round2(t.amount + vat) }
  })

  const totalMinutes = clientReports.reduce((s, r) => s + r.billableMinutes + r.nonBillableMinutes, 0)
  return { clients: clientReports, totals, totalMinutes, runningCount }
}

/** Hours as a decimal string for CSV / tables: 90 min -> "1.50". */
export const decimalHours = (minutes: number) => (minutes / 60).toFixed(2)

function csvCell(v: string | number | null): string {
  const s = v === null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function reportCsv(report: MonthReport): string {
  const rows: (string | number | null)[][] = [
    ['Date', 'Client', 'Start', 'End', 'Break (min)', 'Hours', 'Billable', 'Rate', 'Currency', 'Amount', 'Note'],
  ]
  const hhmm = (iso: string) => {
    const d = new Date(iso)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  for (const r of report.clients) {
    for (const l of r.lines) {
      rows.push([
        localDateKey(new Date(l.entry.start_at)),
        r.client.name,
        hhmm(l.entry.start_at),
        l.entry.end_at ? hhmm(l.entry.end_at) : '',
        l.entry.break_minutes,
        decimalHours(l.minutes),
        l.entry.billable ? 'yes' : 'no',
        l.rate,
        r.client.currency,
        l.amount.toFixed(2),
        l.entry.description,
      ])
    }
  }
  // Byte-order mark so Excel opens Hebrew and other non-Latin text correctly.
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}
