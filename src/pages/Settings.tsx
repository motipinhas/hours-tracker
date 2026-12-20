import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'

export default function Settings() {
  const { session } = useAuth()
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="rounded-xl bg-slate-900 p-4 text-sm">
        <p className="text-slate-400">Signed in as</p>
        <p className="font-medium">{session?.user.email}</p>
      </div>
      <p className="text-slate-400">Rounding, VAT, currency and timezone settings come in M4.</p>
      <button
        onClick={() => supabase.auth.signOut()}
        className="w-full rounded-xl border border-slate-700 py-3 font-medium"
      >
        Sign out
      </button>
    </section>
  )
}
