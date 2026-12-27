import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Button, ErrorText, inputClass } from './ui'

const MIN_LENGTH = 8

function friendly(message: string): string {
  if (/reauthenticat|recent/i.test(message)) {
    return 'For safety, Supabase wants a fresh sign-in before changing the password. Sign out, sign in again with the email link, then set the password right away.'
  }
  if (/different from the old/i.test(message)) return 'That is already your password.'
  return message
}

/** Set or change the account password. The hidden email field lets iPhone Keychain save it for this account. */
export default function PasswordForm({ email }: { email: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`)
    if (password !== confirm) return setError("The two passwords don't match.")
    setStatus('saving')
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setStatus('idle')
      return setError(friendly(error.message))
    }
    localStorage.setItem('hours.loginMode', 'password')
    setPassword('')
    setConfirm('')
    setStatus('saved')
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl bg-slate-900 p-4">
      <div>
        <p className="font-medium">Password</p>
        <p className="text-sm text-slate-400">
          Lets you sign in without an email. Your iPhone can suggest a strong one and save it with Face ID.
        </p>
      </div>
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <input
        type="password"
        autoComplete="new-password"
        placeholder="New password"
        aria-label="New password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value)
          setStatus('idle')
        }}
        className={inputClass}
      />
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Repeat new password"
        aria-label="Repeat new password"
        value={confirm}
        onChange={(e) => {
          setConfirm(e.target.value)
          setStatus('idle')
        }}
        className={inputClass}
      />
      <ErrorText error={error} />
      {status === 'saved' && (
        <p className="rounded-lg bg-emerald-950 px-3 py-2 text-sm text-emerald-200">
          ✓ Password saved. From now on, sign in with your email and this password.
        </p>
      )}
      <Button variant="secondary" className="w-full" disabled={status === 'saving' || !password}>
        {status === 'saving' ? 'Saving…' : 'Save password'}
      </Button>
    </form>
  )
}
