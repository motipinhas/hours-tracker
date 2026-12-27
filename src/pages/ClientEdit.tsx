import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import RetainerSection from '../components/RetainerSection'
import { Button, ErrorText, Field, errorMessage, inputClass } from '../components/ui'
import { addRate, createClient, deleteRate, getSettings, listClients, updateClient } from '../lib/api'
import { formatMoney, localDateKey, rateOn } from '../lib/time'
import { CLIENT_COLORS, CURRENCIES, type Client } from '../lib/types'

export default function ClientEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()

  const [client, setClient] = useState<Client | null>(null)
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('ILS')
  const [color, setColor] = useState(CLIENT_COLORS[0])
  const [notes, setNotes] = useState('')
  const [rate, setRate] = useState('')
  const [rateFrom, setRateFrom] = useState(() => localDateKey(new Date()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (isNew) {
      const s = await getSettings()
      setCurrency(s.default_currency)
      return
    }
    const found = (await listClients()).find((c) => c.id === id)
    if (!found) throw new Error('Client not found')
    setClient(found)
    setName(found.name)
    setCurrency(found.currency)
    setColor(found.color)
    setNotes(found.notes ?? '')
  }

  useEffect(() => {
    load().catch((e) => setError(errorMessage(e)))
  }, [id])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  function onSave(e: FormEvent) {
    e.preventDefault()
    run(async () => {
      const input = { name: name.trim(), currency, color, notes: notes.trim() || null }
      if (isNew) {
        const created = await createClient(input)
        const r = parseFloat(rate)
        if (!Number.isNaN(r)) await addRate(created.id, r, rateFrom)
      } else {
        await updateClient(id!, input)
      }
      navigate('/clients')
    })
  }

  function onAddRate() {
    const r = parseFloat(rate)
    if (Number.isNaN(r) || r < 0) return setError('Enter a valid hourly rate')
    run(async () => {
      await addRate(id!, r, rateFrom)
      setRate('')
      await load()
    })
  }

  const today = localDateKey(new Date())
  const current = client ? rateOn(client.client_rates, today) : null

  return (
    <section className="space-y-5">
      <header className="flex items-center gap-3">
        <Link to="/clients" className="text-2xl text-slate-400" aria-label="Back">
          ‹
        </Link>
        <h1 className="text-2xl font-semibold">{isNew ? 'New client' : 'Edit client'}</h1>
      </header>

      <form onSubmit={onSave} className="space-y-4">
        <Field label="Name">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>

        <Field label="Currency">
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
            {[...new Set([...CURRENCIES, currency])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>

        <div className="space-y-1">
          <span className="text-sm text-slate-400">Color</span>
          <div className="flex flex-wrap gap-3">
            {CLIENT_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                aria-label={`Color ${c}`}
                onClick={() => setColor(c)}
                className={`h-9 w-9 rounded-full ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-950' : ''}`}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>

        <Field label="Notes">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputClass} />
        </Field>

        {isNew && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Hourly rate (${currency})`}>
              <input
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="e.g. 350"
                className={inputClass}
              />
            </Field>
            <Field label="Effective from">
              <input type="date" value={rateFrom} onChange={(e) => setRateFrom(e.target.value)} className={inputClass} />
            </Field>
          </div>
        )}

        <ErrorText error={error} />
        <Button disabled={busy} className="w-full">
          {isNew ? 'Create client' : 'Save'}
        </Button>
      </form>

      {client && (
        <>
          <div className="space-y-3 rounded-xl bg-slate-900 p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">Hourly rates</h2>
              <span className="text-sm text-slate-400">
                Current: {current ? formatMoney(current.hourly_rate, client.currency) : 'none'}
              </span>
            </div>
            {client.client_rates.length === 0 && client.client_retainers.length === 0 && (
              <p className="text-sm text-amber-300">No rate yet. Hours will be tracked but not priced.</p>
            )}
            <ul className="divide-y divide-slate-800">
              {client.client_rates.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    {formatMoney(r.hourly_rate, client.currency)}/h
                    <span className="text-slate-400"> from {r.effective_from}</span>
                    {r.id === current?.id && <span className="ml-2 text-sky-400">current</span>}
                  </span>
                  <button
                    onClick={() => run(async () => { await deleteRate(r.id); await load() })}
                    className="text-slate-500"
                    aria-label="Delete rate"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <Field label={`New rate (${client.currency})`}>
                <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClass} />
              </Field>
              <Field label="From">
                <input type="date" value={rateFrom} onChange={(e) => setRateFrom(e.target.value)} className={inputClass} />
              </Field>
              <Button type="button" variant="secondary" className="col-span-2" disabled={busy || !rate} onClick={onAddRate}>
                Add rate
              </Button>
            </div>
          </div>

          <RetainerSection client={client} onChanged={load} />

          <Button
            variant="secondary"
            className="w-full"
            disabled={busy}
            onClick={() => run(async () => { await updateClient(client.id, { archived: !client.archived }); navigate('/clients') })}
          >
            {client.archived ? 'Restore client' : 'Archive client'}
          </Button>
        </>
      )}
    </section>
  )
}
