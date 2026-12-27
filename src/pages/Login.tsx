import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

// Remember where we were, because iOS may reload the home-screen app while you switch to Mail.
const EMAIL_KEY = 'hours.loginEmail'
const SENT_KEY = 'hours.loginCodeSent'
const MODE_KEY = 'hours.loginMode'

type Mode = 'password' | 'code'

const input =
  'w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-base outline-none focus:border-sky-400'
const primary = 'w-full rounded-xl bg-sky-500 py-3 font-semibold text-slate-950 disabled:opacity-50'

/** Supabase's messages, made a little friendlier. */
function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return 'Wrong email or password. No password yet? Sign in with an email link or code, then set one in Settings.'
  }
  return message
}

export default function Login() {
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) as Mode) ?? 'password')
  const [email, setEmail] = useState(() => localStorage.getItem(EMAIL_KEY) ?? '')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(() => localStorage.getItem(SENT_KEY) === '1')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function switchMode(next: Mode) {
    localStorage.setItem(MODE_KEY, next)
    setMode(next)
    setError(null)
  }

  async function signInWithPassword(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) return setError(friendly(error.message))
    localStorage.setItem(EMAIL_KEY, email.trim())
  }

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    })
    setBusy(false)
    if (error) return setError(friendly(error.message))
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
    if (error) return setError(friendly(error.message))
    localStorage.removeItem(SENT_KEY)
  }

  function useDifferentEmail() {
    localStorage.removeItem(SENT_KEY)
    setSent(false)
    setCode('')
    setError(null)
  }

  const emailField = (
    <input
      type="email"
      required
      autoComplete="username"
      placeholder="you@example.com"
      aria-label="Email"
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      className={input}
    />
  )

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <img src="/favicon.svg" alt="" className="mx-auto h-16 w-16" />
          <h1 className="mt-4 text-2xl font-semibold">Hours Tracker</h1>
        </div>

        <div role="tablist" className="grid grid-cols-2 rounded-xl bg-slate-900 p-1 text-sm">
          {(['password', 'code'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={`rounded-lg py-2 ${mode === m ? 'bg-slate-700 font-medium text-white' : 'text-slate-400'}`}
            >
              {m === 'password' ? 'Password' : 'Email link or code'}
            </button>
          ))}
        </div>

        {mode === 'password' && (
          <form onSubmit={signInWithPassword} className="space-y-3">
            {emailField}
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Password"
              aria-label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={input}
            />
            <button disabled={busy} className={primary}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="text-center text-xs text-slate-500">
              No password yet, or forgot it? Use “Email link or code”, then set a password in Settings.
            </p>
          </form>
        )}

        {mode === 'code' && !sent && (
          <form onSubmit={sendCode} className="space-y-3">
            {emailField}
            <button disabled={busy} className={primary}>
              {busy ? 'Sending…' : 'Email me a sign-in link'}
            </button>
            <p className="text-center text-xs text-slate-500">
              On iPhone, the link signs you in to Safari, not the home-screen app. Sign in there, set a password in
              Settings, then use the Password tab here.
            </p>
          </form>
        )}

        {mode === 'code' && sent && (
          <form onSubmit={verify} className="space-y-3">
            <p className="text-center text-sm text-slate-400">
              We emailed {email}. Tap the link, or type the code if the email shows one.
            </p>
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
              {busy ? 'Checking…' : 'Sign in with code'}
            </button>
            <div className="flex justify-between text-sm text-slate-400">
              <button type="button" onClick={() => sendCode()} disabled={busy} className="underline">
                Send again
              </button>
              <button type="button" onClick={useDifferentEmail} className="underline">
                Different email
              </button>
            </div>
          </form>
        )}

        {error && <p className="rounded-lg bg-rose-950 px-3 py-2 text-sm text-rose-300">{error}</p>}
      </div>
    </div>
  )
}
