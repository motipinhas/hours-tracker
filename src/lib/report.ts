import { localDateKey, rateOn, retainerFor } from './time'
import type { Client, ClientRetainer, RoundingMode, Settings, TimeEntry } from './types'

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
  retainer: ClientRetainer | null // set when a retainer covers this month: amount is its fixed fee
  effectiveRate: number | null // retainer fee ÷ billable hours (retainer months only)
}

export type CurrencyTotal = {
  currency: string
  billableMinutes: number
  amount: number
  vat: number
  total: number
}

export type MonthReport = {
  month?: string // "YYYY-MM"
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

/**
 * `monthKey` is the report month as "YYYY-MM-01". A client whose retainer covers that month is
 * billed the fixed fee instead of hourly, and appears even with no hours.
 */
export function buildReport(
  entries: TimeEntry[],
  clients: Client[],
  settings: Settings,
  monthKey: string,
): MonthReport {
  const byId = new Map(clients.map((c) => [c.id, c]))
  const reports = new Map<string, ClientReport>()
  let runningCount = 0
  const newReport = (client: Client): ClientReport => ({
    client,
    lines: [],
    billableMinutes: 0,
    nonBillableMinutes: 0,
    unpricedMinutes: 0,
    amount: 0,
    rates: [],
    retainer: retainerFor(client.client_retainers ?? [], monthKey),
    effectiveRate: null,
  })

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
      r = newReport(client)
      reports.set(client.id, r)
    }
    const minutes = billedMinutes(e, settings.rounding_minutes, settings.rounding_mode)
    if (r.retainer) {
      // Covered by the monthly fee: hours are tracked but not priced one by one.
      r.lines.push({ entry: e, minutes, rate: null, amount: 0 })
      if (e.billable) r.billableMinutes += minutes
      else r.nonBillableMinutes += minutes
      continue
    }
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

  // Retainer clients are billed even in a month with no hours.
  for (const client of clients) {
    if (reports.has(client.id)) continue
    const r = newReport(client)
    if (r.retainer) reports.set(client.id, r)
  }
  for (const r of reports.values()) {
    if (!r.retainer) continue
    r.amount = r.retainer.monthly_amount
    r.effectiveRate = r.billableMinutes > 0 ? round2(r.amount / (r.billableMinutes / 60)) : null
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
  return { month: monthKey.slice(0, 7), clients: clientReports, totals, totalMinutes, runningCount }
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
    if (r.retainer) {
      const month = r.retainer.start_month.slice(0, 7)
      rows.push([
        `${report.month ?? month}-01`,
        r.client.name,
        '',
        '',
        '',
        decimalHours(r.billableMinutes),
        'yes',
        '',
        r.client.currency,
        r.amount.toFixed(2),
        'Monthly retainer (fixed fee; hours below are included)',
      ])
    }
    for (const l of r.lines) {
      rows.push([
        localDateKey(new Date(l.entry.start_at)),
        r.client.name,
        hhmm(l.entry.start_at),
        l.entry.end_at ? hhmm(l.entry.end_at) : '',
        l.entry.break_minutes,
        decimalHours(l.minutes),
        l.entry.billable ? 'yes' : 'no',
        r.retainer ? 'retainer' : l.rate,
        r.client.currency,
        r.retainer ? '' : l.amount.toFixed(2),
        l.entry.description,
      ])
    }
  }
  // Byte-order mark so Excel opens Hebrew and other non-Latin text correctly.
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}
