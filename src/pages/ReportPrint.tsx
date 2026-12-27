import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { decimalHours } from '../lib/report'
import { formatMoney, formatMonth, formatTime, monthFromParam, monthParam } from '../lib/time'
import { useMonthReport } from '../lib/useMonthReport'

/**
 * A plain, light page meant for "Print → Save as PDF".
 * The browser does the text layout, so Hebrew and other scripts come out right.
 */
export default function ReportPrint() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const month = monthFromParam(params.get('month'))
  const monthKey = monthParam(month)
  const { report, settings, closed, error } = useMonthReport(monthKey, params.get('client'))

  useEffect(() => {
    const previous = document.title
    document.title = `Hours report ${monthKey}` // becomes the PDF's file name in most browsers
    return () => {
      document.title = previous
    }
  }, [monthKey])

  const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' })

  return (
    <div className="print-page min-h-full bg-white text-slate-900">
      <div className="no-print sticky top-0 flex gap-2 border-b border-slate-200 bg-white/95 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
        <button onClick={() => navigate(-1)} className="rounded-lg border border-slate-300 px-4 py-2">
          ‹ Back
        </button>
        <button
          onClick={() => window.print()}
          disabled={!report}
          className="flex-1 rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          Print / Save as PDF
        </button>
      </div>

      <main className="mx-auto max-w-3xl space-y-6 p-6 text-sm">
        <header className="flex items-end justify-between border-b-2 border-slate-900 pb-3">
          <div>
            {settings?.business_name && <p className="text-slate-500">{settings.business_name}</p>}
            <h1 className="text-2xl font-bold">Hours report · {formatMonth(month)}</h1>
          </div>
          <p className="text-right text-xs text-slate-500">
            {closed ? 'Month closed' : 'Month open (may still change)'}
            <br />
            Generated {new Date().toLocaleDateString()}
          </p>
        </header>

        {error && <p className="text-rose-600">{error}</p>}
        {!report && !error && <p>Loading…</p>}
        {report && report.clients.length === 0 && <p>No hours recorded this month.</p>}

        {report && report.clients.length > 0 && (
          <>
            <section className="break-inside-avoid">
              <h2 className="mb-2 text-base font-semibold">Summary</h2>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-slate-500">
                    <th className="py-1.5 font-medium">Client</th>
                    <th className="py-1.5 text-right font-medium">Hours</th>
                    <th className="py-1.5 text-right font-medium">Rate</th>
                    <th className="py-1.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {report.clients.map((r) => (
                    <tr key={r.client.id} className="border-b border-slate-200">
                      <td className="py-1.5"><bdi>{r.client.name}</bdi></td>
                      <td className="py-1.5 text-right tabular-nums">{decimalHours(r.billableMinutes)}</td>
                      <td className="py-1.5 text-right tabular-nums">
                        {r.retainer
                          ? `Retainer ${formatMoney(r.retainer.monthly_amount, r.client.currency)}/mo`
                          : r.rates.map((x) => formatMoney(x, r.client.currency)).join(' / ') || '—'}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{formatMoney(r.amount, r.client.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <table className="mt-3 ml-auto w-64 border-collapse">
                <tbody>
                  {report.totals.map((t) => (
                    <TotalRows key={t.currency} t={t} vatPercent={settings?.vat_percent ?? 0} />
                  ))}
                </tbody>
              </table>
            </section>

            {report.clients.map((r) => (
              <section key={r.client.id} className="break-inside-avoid-page">
                <h2 className="mb-2 flex justify-between border-b border-slate-300 pb-1 text-base font-semibold">
                  <bdi>{r.client.name}</bdi>
                  <span className="tabular-nums">
                    {decimalHours(r.billableMinutes)} h · {formatMoney(r.amount, r.client.currency)}
                  </span>
                </h2>
                {r.retainer && (
                  <p className="mb-2 text-xs text-slate-500">
                    {r.lines.length > 0 ? 'Fixed monthly retainer; the hours below are included.' : 'Fixed monthly retainer.'}
                    {r.effectiveRate !== null &&
                      ` Effective rate ≈ ${formatMoney(r.effectiveRate, r.client.currency)}/h.`}
                    {r.lines.length === 0 && ' No hours recorded this month.'}
                  </p>
                )}
                {r.lines.length > 0 && (
                <table className="w-full table-fixed border-collapse">
                  <colgroup>
                    <col className="w-14" />
                    <col className="w-40" />
                    <col className="w-14" />
                    <col className="w-14" />
                    <col />
                  </colgroup>
                  <thead>
                    <tr className="text-left text-xs text-slate-500">
                      <th className="py-1 font-medium">Date</th>
                      <th className="py-1 font-medium">Time</th>
                      <th className="py-1 text-right font-medium">Break</th>
                      <th className="py-1 text-right font-medium">Hours</th>
                      <th className="py-1 pl-4 font-medium">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.lines.map((l) => (
                      <tr key={l.entry.id} className={`border-t border-slate-100 ${l.entry.billable ? '' : 'text-slate-400'}`}>
                        <td className="py-1 tabular-nums">{date(l.entry.start_at)}</td>
                        <td className="py-1 tabular-nums">
                          {formatTime(l.entry.start_at)}–{formatTime(l.entry.end_at!)}
                        </td>
                        <td className="py-1 text-right tabular-nums">{l.entry.break_minutes || ''}</td>
                        <td className="py-1 text-right tabular-nums">{decimalHours(l.minutes)}</td>
                        <td className="py-1 pl-4">
                          {/* <bdi> keeps Hebrew (or any RTL) notes intact next to the English labels */}
                          {l.entry.description && <bdi>{l.entry.description}</bdi>}
                          {!l.entry.billable && <span className="text-slate-400"> (non-billable)</span>}
                          {l.entry.billable && l.rate === null && !r.retainer && (
                            <span className="text-amber-700"> (no rate)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </section>
            ))}

            {(settings?.rounding_minutes ?? 0) > 0 && (
              <p className="text-xs text-slate-500">
                {settings!.rounding_mode === 'up'
                  ? `Each entry is rounded up to the next ${settings!.rounding_minutes} minutes.`
                  : `Each entry is rounded to the nearest ${settings!.rounding_minutes} minutes.`}
              </p>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function TotalRows({
  t,
  vatPercent,
}: {
  t: { currency: string; amount: number; vat: number; total: number }
  vatPercent: number
}) {
  if (t.vat === 0) {
    return (
      <tr className="font-semibold">
        <td className="py-1">Total {t.currency}</td>
        <td className="py-1 text-right tabular-nums">{formatMoney(t.amount, t.currency)}</td>
      </tr>
    )
  }
  return (
    <>
      <tr>
        <td className="py-0.5">Subtotal {t.currency}</td>
        <td className="py-0.5 text-right tabular-nums">{formatMoney(t.amount, t.currency)}</td>
      </tr>
      <tr>
        <td className="py-0.5">VAT {vatPercent}%</td>
        <td className="py-0.5 text-right tabular-nums">{formatMoney(t.vat, t.currency)}</td>
      </tr>
      <tr className="border-t border-slate-900 font-semibold">
        <td className="py-1">Total {t.currency}</td>
        <td className="py-1 text-right tabular-nums">{formatMoney(t.total, t.currency)}</td>
      </tr>
    </>
  )
}
