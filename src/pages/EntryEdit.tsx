import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button, ErrorText, Field, errorMessage, inputClass } from '../components/ui'
import {
  createEntry,
  deleteEntry,
  getEntry,
  isMonthClosed,
  listClients,
  listEntriesBetween,
  updateEntry,
} from '../lib/api'
import { combineLocal, formatHours, formatTime, localDateKey, localTimeKey } from '../lib/time'
import type { Client, TimeEntry } from '../lib/types'

const LAST_CLIENT_KEY = 'hours.lastClientId'

/** Default for a new entry: the last hour, on quarter-hour marks. */
function defaultTimes() {
  const end = new Date()
  end.setMinutes(Math.floor(end.getMinutes() / 15) * 15, 0, 0)
  const start = new Date(end.getTime() - 60 * 60_000)
  return { date: localDateKey(start), start: localTimeKey(start), end: localTimeKey(end) }
}

export default function EntryEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate('/entries'))

  const [clients, setClients] = useState<Client[]>([])
  const [entry, setEntry] = useState<TimeEntry | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [clientId, setClientId] = useState('')
  const [date, setDate] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [breakMin, setBreakMin] = useState('0')
  const [note, setNote] = useState('')
  const [billable, setBillable] = useState(true)
  const [overlapWarning, setOverlapWarning] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const cs = await listClients()
      setClients(cs)
      if (isNew) {
        const t = defaultTimes()
        const preferred = query.get('client') ?? localStorage.getItem(LAST_CLIENT_KEY)
        const active = cs.filter((c) => !c.archived)
        setClientId(active.find((c) => c.id === preferred)?.id ?? active[0]?.id ?? '')
        setDate(t.date)
        setStart(t.start)
        setEnd(t.end)
      } else {
        const e = await getEntry(id!)
        if (!e) throw new Error('Entry not found')
        const s = new Date(e.start_at)
        setEntry(e)
        setClientId(e.client_id)
        setDate(localDateKey(s))
        setStart(localTimeKey(s))
        setEnd(e.end_at ? localTimeKey(new Date(e.end_at)) : '')
        setBreakMin(String(e.break_minutes))
        setNote(e.description ?? '')
        setBillable(e.billable)
      }
      setLoaded(true)
    })().catch((e) => setError(errorMessage(e)))
  }, [id, isNew, query])

  const running = entry !== null && entry.end_at === null
  const locked = entry?.locked ?? false

  // Work out the actual start/end; an end time at or before the start means it ended the next day.
  const startDate = date && start ? combineLocal(date, start) : null
  let endDate = !running && date && end ? combineLocal(date, end) : null
  const nextDay = Boolean(startDate && endDate && endDate <= startDate)
  if (nextDay && endDate) endDate = new Date(endDate.getTime() + 24 * 60 * 60_000)
  const breakMinutes = Math.max(0, parseInt(breakMin || '0', 10) || 0)
  const workedMs =
    startDate && endDate ? endDate.getTime() - startDate.getTime() - breakMinutes * 60_000 : null

  // Any change to the times clears an earlier overlap warning.
  useEffect(() => setOverlapWarning(null), [date, start, end])

  async function findOverlap(s: Date, e: Date): Promise<string | null> {
    const dayMs = 24 * 60 * 60_000
    const nearby = await listEntriesBetween(new Date(s.getTime() - dayMs), e)
    const now = Date.now()
    const hit = nearby.find((o) => {
      if (o.id === entry?.id) return false
      const oStart = new Date(o.start_at).getTime()
      const oEnd = o.end_at ? new Date(o.end_at).getTime() : now
      return oStart < e.getTime() && oEnd > s.getTime()
    })
    if (!hit) return null
    const name = clients.find((c) => c.id === hit.client_id)?.name ?? 'another entry'
    return `Overlaps ${name} ${formatTime(hit.start_at)}–${hit.end_at ? formatTime(hit.end_at) : 'now'}.`
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!startDate) return setError('Enter a date and start time')
    if (!running && !endDate) return setError('Enter an end time')
    if (workedMs !== null && workedMs <= 0) return setError('The break is longer than the time worked')
    setBusy(true)
    setError(null)
    try {
      if (await isMonthClosed(startDate.getFullYear(), startDate.getMonth() + 1)) {
        setError(
          `${startDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} is closed. Reopen it in Reports to add or move hours there.`,
        )
        return
      }
      if (endDate && !overlapWarning) {
        const warning = await findOverlap(startDate, endDate)
        if (warning) {
          setOverlapWarning(warning)
          return
        }
      }
      const input = {
        client_id: clientId,
        start_at: startDate.toISOString(),
        end_at: endDate ? endDate.toISOString() : null,
        break_minutes: breakMinutes,
        description: note.trim() || null,
        billable,
      }
      if (isNew) await createEntry(input)
      else await updateEntry(id!, input)
      goBack()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!confirm('Delete this entry? This cannot be undone.')) return
    setBusy(true)
    try {
      await deleteEntry(id!)
      goBack()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  const selectable = clients.filter((c) => !c.archived || c.id === clientId)

  return (
    <section className="space-y-5">
      <header className="flex items-center gap-3">
        <button onClick={() => goBack()} className="text-2xl text-slate-400" aria-label="Back">
          ‹
        </button>
        <h1 className="text-2xl font-semibold">{isNew ? 'Add hours' : 'Edit entry'}</h1>
      </header>

      {!loaded && !error && <p className="text-slate-400">Loading…</p>}
      {locked && (
        <p className="rounded-xl bg-slate-900 p-4 text-sm text-slate-300">
          🔒 This entry is in a closed month and can't be changed. Reopen the month in Reports to edit it.
        </p>
      )}
      {running && (
        <p className="rounded-xl bg-emerald-950 p-4 text-sm text-emerald-200">
          This timer is still running. You can fix its start time, client or note here; clock out from the Clock
          screen.
        </p>
      )}

      {loaded && (
        <form onSubmit={onSave} className="space-y-4">
          <fieldset disabled={locked || busy} className="space-y-4">
            <Field label="Client">
              <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={inputClass}>
                {selectable.length === 0 && <option value="">Add a client first</option>}
                {selectable.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Date">
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Start">
                <input type="time" required value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} />
              </Field>
              <Field label={nextDay ? 'End (next day)' : 'End'}>
                {running ? (
                  <div className={`${inputClass} text-emerald-300`}>Running</div>
                ) : (
                  <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
                )}
              </Field>
            </div>

            <Field label="Break (minutes)">
              <input
                inputMode="numeric"
                value={breakMin}
                onChange={(e) => setBreakMin(e.target.value.replace(/\D/g, ''))}
                className={inputClass}
              />
            </Field>

            <Field label="Note">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputClass} />
            </Field>

            <label className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3">
              <span>Billable</span>
              <input
                type="checkbox"
                checked={billable}
                onChange={(e) => setBillable(e.target.checked)}
                className="h-6 w-6 accent-sky-500"
              />
            </label>
          </fieldset>

          {workedMs !== null && workedMs > 0 && (
            <p className="text-center text-slate-300">
              Worked: <span className="font-semibold">{formatHours(workedMs)}</span>
            </p>
          )}

          {overlapWarning && (
            <p className="rounded-lg bg-amber-950 px-3 py-2 text-sm text-amber-200">
              ⚠ {overlapWarning} Tap again to save anyway.
            </p>
          )}
          <ErrorText error={error} />

          {!locked && (
            <Button disabled={busy || !clientId} className="w-full">
              {overlapWarning ? 'Save anyway' : isNew ? 'Add entry' : 'Save'}
            </Button>
          )}
          {!isNew && !locked && !running && (
            <Button type="button" variant="secondary" className="w-full text-rose-300" disabled={busy} onClick={onDelete}>
              Delete entry
            </Button>
          )}
        </form>
      )}
      {!loaded && <ErrorText error={error} />}
    </section>
  )
}
