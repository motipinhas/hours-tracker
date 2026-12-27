import { useState } from 'react'
import { addRetainer, deleteRetainer, retainersAvailable, setRetainerEnd } from '../lib/api'
import { formatMoney, formatMonthKey, monthStartKey, retainerFor } from '../lib/time'
import type { Client } from '../lib/types'
import { Button, ErrorText, Field, errorMessage, inputClass } from './ui'

/** <input type="month"> uses "YYYY-MM"; the database stores the first day of the month. */
const toKey = (month: string) => `${month}-01`

export default function RetainerSection({ client, onChanged }: { client: Client; onChanged: () => Promise<void> }) {
  const thisMonth = monthStartKey(new Date())
  const [amount, setAmount] = useState('')
  const [start, setStart] = useState(thisMonth.slice(0, 7))
  const [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const retainers = client.client_retainers
  const current = retainerFor(retainers, thisMonth)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await onChanged()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  function onAdd() {
    const value = parseFloat(amount.replace(',', '.'))
    if (Number.isNaN(value) || value < 0) return setError('Enter the monthly amount')
    if (!start) return setError('Choose the first month')
    const startKey = toKey(start)
    const endKey = end ? toKey(end) : null
    if (endKey && endKey < startKey) return setError('The last month is before the first month')
    const overlaps = retainers.some(
      (r) => r.start_month <= (endKey ?? '9999-12-01') && (r.end_month ?? '9999-12-01') >= startKey,
    )
    if (overlaps) return setError('This overlaps an existing retainer. End or delete that one first.')
    run(async () => {
      await addRetainer(client.id, value, startKey, endKey)
      setAmount('')
      setEnd('')
    })
  }

  if (!retainersAvailable) {
    return (
      <div className="space-y-1 rounded-xl bg-slate-900 p-4 text-sm">
        <h2 className="font-semibold">Monthly retainer</h2>
        <p className="text-amber-300">
          Retainers need a small database update. In Supabase, run supabase/migrations/0004_retainers.sql in the SQL
          Editor, then reopen this screen.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-xl bg-slate-900 p-4">
      <div>
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Monthly retainer</h2>
          <span className="text-sm text-slate-400">
            {current ? `${formatMoney(current.monthly_amount, client.currency)}/mo now` : 'none now'}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          A fixed fee per month. Months it covers are billed at this amount whatever the hours; other months are
          billed hourly.
        </p>
      </div>

      {retainers.length > 0 && (
        <ul className="divide-y divide-slate-800">
          {retainers.map((r) => (
            <li key={r.id} className="space-y-1 py-2 text-sm">
              <div className="flex items-center justify-between">
                <span>
                  {formatMoney(r.monthly_amount, client.currency)}/mo
                  <span className="text-slate-400">
                    {' '}
                    {formatMonthKey(r.start_month)} – {r.end_month ? formatMonthKey(r.end_month) : 'ongoing'}
                  </span>
                  {r.id === current?.id && <span className="ml-2 text-sky-400">current</span>}
                </span>
                <button
                  onClick={() => confirm('Delete this retainer? Months it covered go back to hourly billing.') && run(() => deleteRetainer(r.id))}
                  className="text-slate-500"
                  aria-label="Delete retainer"
                  disabled={busy}
                >
                  ✕
                </button>
              </div>
              {r.end_month === null && (
                <button
                  className="text-xs text-slate-400 underline"
                  disabled={busy}
                  onClick={() => {
                    // This month is the last one covered (or the first month, if it hasn't started yet).
                    const last = r.start_month > thisMonth ? r.start_month : thisMonth
                    if (confirm(`End this retainer after ${formatMonthKey(last)}? Later months are billed hourly.`))
                      run(() => setRetainerEnd(r.id, last))
                  }}
                >
                  End retainer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Field label={`Amount per month (${client.currency})`}>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 10000"
            className={inputClass}
          />
        </Field>
        <Field label="First month">
          <input type="month" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Last month (optional)">
          <input type="month" value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
        </Field>
        <div className="flex items-end">
          <Button type="button" variant="secondary" className="w-full" disabled={busy || !amount} onClick={onAdd}>
            Add retainer
          </Button>
        </div>
      </div>
      <ErrorText error={error} />
    </div>
  )
}
