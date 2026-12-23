import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorText, errorMessage, inputClass } from '../components/ui'
import { listClients, listEntriesBetween } from '../lib/api'
import {
  addMonths,
  entryMs,
  formatDayHeading,
  formatHours,
  formatMonth,
  formatTime,
  localDateKey,
  startOfMonth,
} from '../lib/time'
import type { Client, TimeEntry } from '../lib/types'

/** Month is kept in the URL (?month=2026-12) so going back from an edit returns to the same month. */
function monthFromParam(value: string | null): Date {
  const m = value?.match(/^(\d{4})-(\d{2})$/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : startOfMonth(new Date())
}

function monthParam(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function Entries() {
  const [params, setParams] = useSearchParams()
  const month = monthFromParam(params.get('month'))
  const clientFilter = params.get('client') ?? ''
  const [clients, setClients] = useState<Client[]>([])
  const [entries, setEntries] = useState<TimeEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const now = new Date()
  const monthKey = monthParam(month)

  useEffect(() => {
    const from = monthFromParam(monthKey)
    setEntries(null)
    Promise.all([listClients(), listEntriesBetween(from, addMonths(from, 1))])
      .then(([cs, es]) => {
        setClients(cs)
        setEntries(es)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [monthKey])

  function update(next: { month?: Date; client?: string }) {
    const p = new URLSearchParams(params)
    if (next.month) p.set('month', monthParam(next.month))
    if (next.client !== undefined) {
      if (next.client) p.set('client', next.client)
      else p.delete('client')
    }
    setParams(p, { replace: true })
  }

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const filtered = (entries ?? []).filter((e) => !clientFilter || e.client_id === clientFilter)

  const days = useMemo(() => {
    const groups = new Map<string, TimeEntry[]>()
    for (const e of filtered) {
      const key = localDateKey(new Date(e.start_at))
      groups.set(key, [...(groups.get(key) ?? []), e])
    }
    return [...groups.entries()]
  }, [filtered])

  const monthMs = filtered.reduce((s, e) => s + entryMs(e, now), 0)
  const isCurrentMonth = monthKey === monthParam(startOfMonth(now))
  const newLink = `/entries/new${clientFilter ? `?client=${clientFilter}` : ''}`

  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Entries</h1>
        <Link to={newLink} className="rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950">
          + Add
        </Link>
      </header>

      <div className="flex items-center justify-between rounded-xl bg-slate-900 p-2">
        <button
          onClick={() => update({ month: addMonths(month, -1) })}
          className="px-4 py-2 text-xl text-slate-300"
          aria-label="Previous month"
        >
          ‹
        </button>
        <div className="text-center">
          <p className="font-medium">{formatMonth(month)}</p>
          <p className="text-sm text-slate-400 tabular-nums">{formatHours(monthMs)}</p>
        </div>
        <button
          onClick={() => update({ month: addMonths(month, 1) })}
          disabled={isCurrentMonth}
          className="px-4 py-2 text-xl text-slate-300 disabled:opacity-20"
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      <select
        aria-label="Filter by client"
        value={clientFilter}
        onChange={(e) => update({ client: e.target.value })}
        className={inputClass}
      >
        <option value="">All clients</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.archived ? ' (archived)' : ''}
          </option>
        ))}
      </select>

      <ErrorText error={error} />
      {entries === null && !error && <p className="text-slate-400">Loading…</p>}
      {entries !== null && days.length === 0 && (
        <p className="rounded-xl bg-slate-900 p-4 text-slate-300">No entries this month.</p>
      )}

      {days.map(([dayKey, dayEntries]) => {
        const dayMs = dayEntries.reduce((s, e) => s + entryMs(e, now), 0)
        return (
          <div key={dayKey} className="space-y-1.5">
            <div className="flex justify-between px-1 text-sm text-slate-400">
              <span>{formatDayHeading(new Date(dayEntries[0].start_at))}</span>
              <span className="tabular-nums">{formatHours(dayMs)}</span>
            </div>
            <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl bg-slate-900">
              {dayEntries.map((e) => {
                const c = clientById.get(e.client_id)
                return (
                  <li key={e.id}>
                    <Link to={`/entries/${e.id}`} className="flex items-center gap-3 px-4 py-3 text-sm active:bg-slate-800">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c?.color ?? '#64748b' }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">
                          {c?.name ?? 'Unknown client'}
                          {!e.billable && <span className="ml-2 text-xs text-amber-300">non-billable</span>}
                          {e.locked && <span className="ml-2 text-xs text-slate-500">🔒</span>}
                        </span>
                        {e.description && <span className="block truncate text-slate-500">{e.description}</span>}
                      </span>
                      <span className="text-right text-slate-400">
                        {formatTime(e.start_at)}–{e.end_at ? formatTime(e.end_at) : 'now'}
                        {e.break_minutes > 0 && <span className="block text-xs">−{e.break_minutes}m break</span>}
                      </span>
                      <span className="w-14 text-right tabular-nums">{formatHours(entryMs(e, now))}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
