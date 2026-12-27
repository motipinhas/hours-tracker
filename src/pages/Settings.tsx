import { useEffect, useState, type FormEvent } from 'react'
import PasswordForm from '../components/PasswordForm'
import { Button, ErrorText, Field, errorMessage, inputClass } from '../components/ui'
import { exportAll, getSettings, saveSettings } from '../lib/api'
import { useAuth } from '../lib/auth'
import { shareOrDownload } from '../lib/share'
import { supabase } from '../lib/supabase'
import { localDateKey } from '../lib/time'
import { CURRENCIES, type Settings as SettingsT } from '../lib/types'

// One list for step and direction; stored as rounding_minutes + rounding_mode.
const STEPS = [5, 6, 10, 15, 30]
const stepLabel = (m: number) => (m === 6 ? '6 minutes (0.1 h)' : `${m} minutes`)
const ROUNDING = [
  { value: 'nearest:0', label: 'No rounding (exact minutes)' },
  ...STEPS.map((m) => ({ value: `nearest:${m}`, label: `Nearest ${stepLabel(m)}` })),
  ...STEPS.map((m) => ({ value: `up:${m}`, label: `Always up to the next ${stepLabel(m)}` })),
]

const WEEK_START = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 6, label: 'Saturday' },
]

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export default function Settings() {
  const { session } = useAuth()
  const [form, setForm] = useState<SettingsT | null>(null)
  const [vat, setVat] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [busyBackup, setBusyBackup] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getSettings()
      .then((s) => {
        setForm(s)
        setVat(String(Number(s.vat_percent)))
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])

  function set<K extends keyof SettingsT>(key: K, value: SettingsT[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f))
    setStatus('idle')
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    const vatNum = vat.trim() === '' ? 0 : Number(vat.replace(',', '.'))
    if (Number.isNaN(vatNum) || vatNum < 0 || vatNum > 100) return setError('VAT must be a number from 0 to 100')
    setStatus('saving')
    setError(null)
    try {
      await saveSettings({
        business_name: form.business_name?.trim() || null,
        default_currency: form.default_currency,
        vat_percent: vatNum,
        rounding_minutes: form.rounding_minutes,
        rounding_mode: form.rounding_minutes === 0 ? 'nearest' : form.rounding_mode,
        week_start: form.week_start,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || form.timezone,
      })
      setStatus('saved')
    } catch (err) {
      setError(errorMessage(err))
      setStatus('idle')
    }
  }

  async function backup() {
    setBusyBackup(true)
    setError(null)
    try {
      const json = await exportAll()
      await shareOrDownload(`hours-backup-${localDateKey(new Date())}.json`, json, 'application/json')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusyBackup(false)
    }
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      {!form && !error && <p className="text-slate-400">Loading…</p>}

      {form && (
        <form onSubmit={onSave} className="space-y-4">
          <h2 className="text-sm font-medium tracking-wide text-slate-400 uppercase">Billing</h2>

          <Field label="Business name (shown on PDF reports)">
            <input
              value={form.business_name ?? ''}
              onChange={(e) => set('business_name', e.target.value)}
              placeholder="e.g. Your Name Consulting"
              className={inputClass}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="VAT %">
              <input
                inputMode="decimal"
                value={vat}
                onChange={(e) => {
                  setVat(e.target.value)
                  setStatus('idle')
                }}
                placeholder="0"
                className={inputClass}
              />
            </Field>
            <Field label="Default currency">
              <select
                value={form.default_currency}
                onChange={(e) => set('default_currency', e.target.value)}
                className={inputClass}
              >
                {[...new Set([...CURRENCIES, form.default_currency])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
          </div>
          <p className="-mt-2 text-xs text-slate-500">
            VAT is added to report totals. Use 0 if you don't charge VAT. The default currency is preselected for new
            clients.
          </p>

          <Field label="Round each entry to">
            <select
              value={form.rounding_minutes === 0 ? 'nearest:0' : `${form.rounding_mode}:${form.rounding_minutes}`}
              onChange={(e) => {
                const [mode, minutes] = e.target.value.split(':')
                set('rounding_mode', mode as SettingsT['rounding_mode'])
                set('rounding_minutes', Number(minutes))
              }}
              className={inputClass}
            >
              {ROUNDING.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <p className="-mt-2 text-xs text-slate-500">
            Applies to reports and exports. Your recorded times never change. Rounding up ignores stray seconds, so
            1:00:20 counts as one hour.
          </p>

          <h2 className="pt-2 text-sm font-medium tracking-wide text-slate-400 uppercase">Calendar</h2>
          <Field label="Week starts on">
            <select
              value={form.week_start}
              onChange={(e) => set('week_start', Number(e.target.value))}
              className={inputClass}
            >
              {WEEK_START.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </Field>

          <ErrorText error={error} />
          <Button className="w-full" disabled={status === 'saving'}>
            {status === 'saving' ? 'Saving…' : status === 'saved' ? '✓ Saved' : 'Save settings'}
          </Button>
        </form>
      )}

      <div className="space-y-3">
        <h2 className="text-sm font-medium tracking-wide text-slate-400 uppercase">Your data</h2>
        <Button variant="secondary" className="w-full" disabled={busyBackup} onClick={backup}>
          {busyBackup ? 'Preparing…' : 'Download full backup (JSON)'}
        </Button>
        <p className="text-xs text-slate-500">
          All clients, rates, entries and settings in one file. Save it to Files or iCloud now and then.
        </p>
      </div>

      {!isStandalone() && (
        <div className="space-y-1 rounded-xl bg-slate-900 p-4 text-sm">
          <p className="font-medium">Install on your iPhone</p>
          <p className="text-slate-400">
            In Safari, tap the Share button, then <span className="text-slate-200">Add to Home Screen</span>. The app
            then opens full screen, like a regular app.
          </p>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-sm font-medium tracking-wide text-slate-400 uppercase">Account</h2>
        <div className="rounded-xl bg-slate-900 p-4 text-sm">
          <p className="text-slate-400">Signed in as</p>
          <p className="font-medium">{session?.user.email}</p>
        </div>
        <PasswordForm email={session?.user.email ?? ''} />
        <Button variant="secondary" className="w-full" onClick={() => {
            window.history.replaceState(null, '', '/') // sign back in to the Clock screen
            supabase.auth.signOut({ scope: 'local' }) // this device only
          }}>
          Sign out
        </Button>
        <p className="text-center text-xs text-slate-600">Version {__APP_VERSION__}</p>
      </div>
    </section>
  )
}
