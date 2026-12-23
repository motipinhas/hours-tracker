import { createClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

/**
 * Keep only the project's base address (https://xxxx.supabase.co).
 * The dashboard also shows addresses like https://xxxx.supabase.co/rest/v1/ –
 * pasting one of those would make every request go to the wrong path.
 */
function baseUrl(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    return new URL(value.includes('://') ? value : `https://${value}`).origin
  } catch {
    return undefined
  }
}

const url = baseUrl(rawUrl)

export const isConfigured = Boolean(url && anonKey)

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
