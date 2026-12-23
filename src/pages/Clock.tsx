import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, ErrorText, errorMessage, inputClass } from '../components/ui'
import {
  clockIn,
  clockOut,
  deleteEntry,
  getRunningEntry,
  getSettings,
  listClients,
  listEntriesSince,
  updateRunningNote,
} from '../lib/api'
import { entryMs, formatClock, formatHours, formatTime, startOfDay, startOfWeek } from '../lib/time'
import type { Client, TimeEntry } from '../lib/types'

const LAST_CLIENT_KEY = 'hours.lastClientId'
const LONG_RUNNING_MS = 10 * 3_600_000

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export default function Clock() {
  const [clients, setClients] = useState<Client[]>([])
  const [running, setRunning] = useState<TimeEntry | null>(null)
  const [entries, setEntries] = useState<TimeEntry[]>([])
  const [weekStart, setWeekStart] = useState(0)
  const [selected, setSelected] = useState<string | null>(() => localStorage.getItem(LAST_CLIENT_KEY))
  const [note, setNote] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const now = useNow(1000)

  const refresh = useCallback(async () => {
    const settings = await getSettings()
    const since = startOfWeek(new Date(), settings.week_start)
    const [cs, run, es] = await Promise.all([listClients(), getRunningEntry(), listEntriesSince(since)])
    setWeekStart(settings.week_start)
    setClients(cs.filter((c) => !c.archived))
    setRunning(run)
    setNote(run?.description ?? '')
    setEntries(es)
    setLoaded(true)
  }, [])

  useEffect(() => {
    refresh().catch((e) => setError(errorMessage(e)))
    // Re-sync when the app comes back to the foreground (e.g. clocked out on another device).
    const onVisible = () => document.visibilityState === 'visible' && refresh().catch(() => {})
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(errorMessage(e))
      await refresh().catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  const start = (clientId: string) =>
    run(async () => {
      if (running) await clockOut(running.id, note)
      await clockIn(clientId)
      localStorage.setItem(LAST_CLIENT_KEY, clientId)
      setSelected(clientId)
      await refresh()
    })

  const stop = () =>
    run(async () => {
      if (running) await clockOut(running.id, note)
      await refresh()
    })

  const discard = () => {
    if (!running || !confirm('Discard this running timer? The time will not be saved.')) return
    run(async () => {
      await deleteEntry(running.id)
      await refresh()
    })
  }

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const todayStart = startOfDay(now)
  const weekStartDate = startOfWeek(now, weekStart)
  const todayEntries = entries.filter((e) => new Date(e.start_at) >= todayStart)
  const todayMs = todayEntries.reduce((s, e) => s + entryMs(e, now), 0)
  const weekMs = entries
    .filter((e) => new Date(e.start_at) >= weekStartDate)
    .reduce((s, e) => s + entryMs(e, now), 0)

  if (!loaded) {
    return (
      <div className="space-y-4">
        <ErrorText error={error} />
        {!error && <p className="text-slate-400">Loading…</p>}
      </div>
    )
  }

  if (clients.length === 0 && !running) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Clock</h1>
        <p className="rounded-xl bg-slate-900 p-4 text-slate-300">Add a client first, then you can clock in.</p>
        <Link to="/clients/new" className="block rounded-xl bg-sky-500 py-3 text-center font-semibold text-slate-950">
          Add client
        </Link>
      </section>
    )
  }

  const runningClient = running ? clientById.get(running.client_id) : null
  const selectedClient = selected ? clientById.get(selected) : undefined

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Clock</h1>
      <ErrorText error={error} />

      {running ? (
        <div
          className="space-y-4 rounded-2xl border-2 bg-slate-900 p-5"
          style={{ borderColor: runningClient?.color ?? '#38bdf8' }}
        >
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
            <span className="font-medium">{runningClient?.name ?? 'Unknown client'}</span>
            <span className="ml-auto text-sm text-slate-400">since {formatTime(running.start_at)}</span>
          </div>
          <p className="text-center font-mono text-6xl font-light tabular-nums">{formatClock(entryMs(running, now))}</p>
          {entryMs(running, now) > LONG_RUNNING_MS && (
            <p className="rounded-lg bg-amber-950 px-3 py-2 text-sm text-amber-200">
              Running for over {LONG_RUNNING_MS / 3_600_000} hours. Forgot to clock out? Clock out now, then fix the
              end time under Entries.
            </p>
          )}
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (running.description ?? '') && updateRunningNote(running.id, note).catch(() => {})}
            placeholder="What are you working on? (optional)"
            className={inputClass}
          />
          <Button variant="danger" className="w-full py-5 text-xl" disabled={busy} onClick={stop}>
            Clock out
          </Button>
          <button onClick={discard} disabled={busy} className="w-full text-sm text-slate-500 underline">
            Discard timer
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <ClientChips clients={clients} selected={selected} onSelect={setSelected} />
          <Button
            className="w-full py-5 text-xl"
            disabled={busy || !selectedClient}
            onClick={() => selectedClient && start(selectedClient.id)}
          >
            {selectedClient ? `Clock in · ${selectedClient.name}` : 'Select a client'}
          </Button>
          <Link to="/entries/new" className="block text-center text-sm text-slate-400 underline">
            Forgot to clock? Add hours manually
          </Link>
        </div>
      )}

      {running && clients.length > 1 && (
        <div className="space-y-2">
          <p className="text-sm text-slate-400">Switch to another client (clocks out of the current one):</p>
          <ClientChips
            clients={clients.filter((c) => c.id !== running.client_id)}
            selected={null}
            onSelect={(id) => !busy && start(id)}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Today" value={formatHours(todayMs)} />
        <Stat label="This week" value={formatHours(weekMs)} />
      </div>

      {todayEntries.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-medium text-slate-400">Today</h2>
          <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl bg-slate-900">
            {todayEntries.map((e) => {
              const c = clientById.get(e.client_id)
              return (
                <li key={e.id}>
                  <Link to={`/entries/${e.id}`} className="flex items-center gap-3 px-4 py-3 text-sm active:bg-slate-800">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c?.color ?? '#64748b' }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{c?.name ?? 'Archived client'}</span>
                    {e.description && <span className="block truncate text-slate-500">{e.description}</span>}
                  </span>
                  <span className="text-slate-400">
                    {formatTime(e.start_at)}–{e.end_at ? formatTime(e.end_at) : 'now'}
                  </span>
                  <span className="w-14 text-right tabular-nums">{formatHours(entryMs(e, now))}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}

function ClientChips({
  clients,
  selected,
  onSelect,
}: {
  clients: Client[]
  selected: string | null
  onSelect: (id: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {clients.map((c) => {
        const active = c.id === selected
        return (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm ${
              active ? 'border-transparent text-slate-950' : 'border-slate-700 text-slate-200'
            }`}
            style={active ? { background: c.color } : undefined}
          >
            {!active && <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />}
            {c.name}
          </button>
        )
      })}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-900 p-4">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  )
}
