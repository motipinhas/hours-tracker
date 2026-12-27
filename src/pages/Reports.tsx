import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import MonthNav from '../components/MonthNav'
import { Button, ErrorText, errorMessage } from '../components/ui'
import { closeMonth, reopenMonth } from '../lib/api'
import { reportCsv, type ClientReport } from '../lib/report'
import { shareOrDownload } from '../lib/share'
import {
  addMonths,
  formatDayHeading,
  formatHours,
  formatMoney,
  formatMonth,
  formatTime,
  monthFromParam,
  monthParam,
} from '../lib/time'
import { useMonthReport } from '../lib/useMonthReport'

const minutesToMs = (m: number) => m * 60_000

export default function Reports() {
  const [params, setParams] = useSearchParams()
  const month = monthFromParam(params.get('month'))
  const monthKey = monthParam(month)
  const { report, settings, closed, error, reload } = useMonthReport(monthKey)
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const setMonth = (m: Date) => setParams({ month: monthParam(m) }, { replace: true })

  async function toggleClosed() {
    if (!report) return
    const label = formatMonth(month)
    if (!closed && report.runningCount > 0) {
      return setActionError('A timer is still running in this month. Clock out before closing it.')
    }
    const question = closed
      ? `Reopen ${label}? Its entries become editable again.`
      : `Close ${label}? Its entries will be locked so they can't change by accident. You can reopen it later.`
    if (!confirm(question)) return
    setBusy(true)
    setActionError(null)
    try {
      const from = month
      const to = addMonths(month, 1)
      if (closed) await reopenMonth(from.getFullYear(), from.getMonth() + 1, from, to)
      else await closeMonth(from.getFullYear(), from.getMonth() + 1, from, to)
      await reload()
    } catch (e) {
      setActionError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function exportCsv() {
    if (!report) return
    await shareOrDownload(`hours-${monthKey}.csv`, reportCsv(report), 'text/csv')
  }

  const empty = report && report.clients.length === 0

  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Reports</h1>
        {closed && <span className="rounded-full bg-slate-800 px-3 py-1 text-sm text-slate-300">🔒 Closed</span>}
      </header>

      <MonthNav
        month={month}
        onChange={setMonth}
        subtitle={report ? formatHours(minutesToMs(report.totalMinutes)) : undefined}
      />

      <ErrorText error={error} />
      {!report && !error && <p className="text-slate-400">Loading…</p>}
      {empty && <p className="rounded-xl bg-slate-900 p-4 text-slate-300">No hours recorded this month.</p>}

      {report && !empty && (
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(report.totals.length, 2)}, 1fr)` }}>
            {report.totals.map((t) => (
              <div key={t.currency} className="rounded-xl bg-slate-900 p-4">
                <p className="text-sm text-slate-400">
                  {t.currency} · {formatHours(minutesToMs(t.billableMinutes))} billable
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(t.amount, t.currency)}</p>
                {t.vat > 0 && (
                  <p className="text-sm text-slate-400">
                    +{settings?.vat_percent}% VAT = {formatMoney(t.total, t.currency)}
                  </p>
                )}
              </div>
            ))}
          </div>

          {report.runningCount > 0 && (
            <p className="rounded-lg bg-emerald-950 px-3 py-2 text-sm text-emerald-200">
              A timer is still running; it's left out until you clock out.
            </p>
          )}

          <ul className="space-y-2">
            {report.clients.map((r) => (
              <ClientCard
                key={r.client.id}
                r={r}
                expanded={open === r.client.id}
                onToggle={() => setOpen(open === r.client.id ? null : r.client.id)}
              />
            ))}
          </ul>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <Button variant="secondary" onClick={exportCsv}>
              Export CSV
            </Button>
            <Link
              to={`/reports/print?month=${monthKey}`}
              className="rounded-xl border border-slate-700 px-4 py-3 text-center"
            >
              PDF report
            </Link>
          </div>
        </>
      )}

      {report && (
        <>
          <ErrorText error={actionError} />
          <Button variant={closed ? 'secondary' : 'ghost'} className="w-full" disabled={busy} onClick={toggleClosed}>
            {closed ? 'Reopen month' : '🔒 Close month'}
          </Button>
        </>
      )}
    </section>
  )
}

function ClientCard({ r, expanded, onToggle }: { r: ClientReport; expanded: boolean; onToggle: () => void }) {
  const cur = r.client.currency
  const rateText = r.retainer
    ? `Retainer ${formatMoney(r.retainer.monthly_amount, cur)}/mo${r.effectiveRate !== null ? ` · ≈ ${formatMoney(r.effectiveRate, cur)}/h` : ''}`
    : r.rates.length === 0
      ? 'no rate'
      : r.rates.map((x) => `${formatMoney(x, cur)}/h`).join(' → ')
  return (
    <li className="overflow-hidden rounded-xl bg-slate-900">
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.client.color }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{r.client.name}</span>
          <span className="block text-sm text-slate-400">
            {formatHours(minutesToMs(r.billableMinutes))} · {rateText}
          </span>
        </span>
        <span className="text-right font-semibold tabular-nums">{formatMoney(r.amount, cur)}</span>
        <span className={`text-slate-500 transition ${expanded ? 'rotate-90' : ''}`}>›</span>
      </button>
      {(r.unpricedMinutes > 0 || r.nonBillableMinutes > 0) && (
        <div className="space-y-1 px-4 pb-3 text-xs">
          {r.unpricedMinutes > 0 && (
            <p className="text-amber-300">
              ⚠ {formatHours(minutesToMs(r.unpricedMinutes))} without a rate (not priced).{' '}
              <Link to={`/clients/${r.client.id}`} className="underline">
                Set a rate
              </Link>
            </p>
          )}
          {r.nonBillableMinutes > 0 && (
            <p className="text-slate-400">+ {formatHours(minutesToMs(r.nonBillableMinutes))} non-billable</p>
          )}
        </div>
      )}
      {expanded && r.lines.length === 0 && (
        <p className="border-t border-slate-800 px-4 py-3 text-sm text-slate-400">
          No hours this month. The retainer fee is billed anyway.
        </p>
      )}
      {expanded && r.lines.length > 0 && (
        <ul className="divide-y divide-slate-800 border-t border-slate-800">
          {r.lines.map((l) => (
            <li key={l.entry.id}>
              <Link to={`/entries/${l.entry.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm active:bg-slate-800">
                <span className="w-24 shrink-0 text-slate-400">{formatDayHeading(new Date(l.entry.start_at))}</span>
                <span className="min-w-0 flex-1 truncate text-slate-300">
                  {l.entry.description || `${formatTime(l.entry.start_at)}–${formatTime(l.entry.end_at!)}`}
                </span>
                <span className="tabular-nums">{formatHours(minutesToMs(l.minutes))}</span>
                <span className={`w-20 text-right tabular-nums ${l.entry.billable ? '' : 'text-slate-500'}`}>
                  {!l.entry.billable ? 'n/b' : r.retainer ? 'incl.' : l.rate === null ? '—' : formatMoney(l.amount, cur)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
