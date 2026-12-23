import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

// Remember where we were, because iOS may reload the home-screen app while you switch to Mail.
const EMAIL_KEY = 'hours.loginEmail'
const SENT_KEY = 'hours.loginCodeSent'

export default function Login() {
  const [email, setEmail] = useState(() => localStorage.getItem(EMAIL_KEY) ?? '')
  const [sent, setSent] = useState(() => localStorage.getItem(SENT_KEY) === '1')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    })
    setBusy(false)
    if (error) return setError(error.message)
    localStorage.setItem(EMAIL_KEY, email.trim())
    localStorage.setItem(SENT_KEY, '1')
    setSent(true)
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' })
    setBusy(false)
    if (error) return setError(error.message)
    localStorage.removeItem(SENT_KEY)
  }

  function useDifferentEmail() {
    localStorage.removeItem(SENT_KEY)
    setSent(false)
    setCode('')
    setError(null)
  }

  const input =
    'w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-base outline-none focus:border-sky-400'
  const primary = 'w-full rounded-xl bg-sky-500 py-3 font-semibold text-slate-950 disabled:opacity-50'

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <img src="/favicon.svg" alt="" className="mx-auto h-16 w-16" />
          <h1 className="mt-4 text-2xl font-semibold">Hours Tracker</h1>
          <p className="mt-1 text-sm text-slate-400">
            {sent ? `We emailed a code to ${email}` : 'Sign in with a code sent to your email'}
          </p>
        </div>

        {sent ? (
          <form onSubmit={verify} className="space-y-3">
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              placeholder="123456"
              aria-label="Sign-in code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className={`${input} text-center font-mono text-2xl tracking-[0.4em]`}
            />
            <button disabled={busy || code.length < 6} className={primary}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <div className="flex justify-between text-sm text-slate-400">
              <button type="button" onClick={() => sendCode()} disabled={busy} className="underline">
                Send a new code
              </button>
              <button type="button" onClick={useDifferentEmail} className="underline">
                Different email
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={sendCode} className="space-y-3">
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              aria-label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
            />
            <button disabled={busy} className={primary}>
              {busy ? 'Sending…' : 'Email me a code'}
            </button>
          </form>
        )}
        {error && <p className="rounded-lg bg-rose-950 px-3 py-2 text-sm text-rose-300">{error}</p>}
      </div>
    </div>
  )
}
