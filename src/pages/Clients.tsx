import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorText, errorMessage } from '../components/ui'
import { listClients } from '../lib/api'
import { formatMoney, localDateKey, monthStartKey, rateOn, retainerFor } from '../lib/time'
import type { Client } from '../lib/types'

export default function Clients() {
  const [clients, setClients] = useState<Client[] | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listClients().then(setClients).catch((e) => setError(errorMessage(e)))
  }, [])

  const today = localDateKey(new Date())
  const visible = (clients ?? []).filter((c) => showArchived || !c.archived)
  const archivedCount = (clients ?? []).filter((c) => c.archived).length

  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Clients</h1>
        <Link to="/clients/new" className="rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950">
          + Add
        </Link>
      </header>
      <ErrorText error={error} />
      {clients === null && !error && <p className="text-slate-400">Loading…</p>}
      {clients?.length === 0 && (
        <p className="rounded-xl bg-slate-900 p-4 text-slate-300">
          No clients yet. Add your first client to start tracking hours.
        </p>
      )}
      <ul className="space-y-2">
        {visible.map((c) => {
          const rate = rateOn(c.client_rates, today)
          const retainer = retainerFor(c.client_retainers, monthStartKey(new Date()))
          return (
            <li key={c.id}>
              <Link
                to={`/clients/${c.id}`}
                className={`flex items-center gap-3 rounded-xl bg-slate-900 p-4 ${c.archived ? 'opacity-50' : ''}`}
              >
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                <span className="flex-1 truncate font-medium">{c.name}</span>
                <span className="text-sm text-slate-400">
                  {retainer
                    ? `${formatMoney(retainer.monthly_amount, c.currency)}/mo`
                    : rate
                      ? `${formatMoney(rate.hourly_rate, c.currency)}/h`
                      : `No rate · ${c.currency}`}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      {archivedCount > 0 && (
        <button onClick={() => setShowArchived((v) => !v)} className="text-sm text-slate-400 underline">
          {showArchived ? 'Hide' : 'Show'} archived ({archivedCount})
        </button>
      )}
    </section>
  )
}
