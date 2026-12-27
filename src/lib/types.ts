export type ClientRate = {
  id: string
  client_id: string
  hourly_rate: number
  effective_from: string // YYYY-MM-DD
}

export type ClientRetainer = {
  id: string
  client_id: string
  monthly_amount: number
  start_month: string // YYYY-MM-01
  end_month: string | null // YYYY-MM-01, inclusive; null = open-ended
}

export type Client = {
  id: string
  name: string
  currency: string
  color: string
  notes: string | null
  archived: boolean
  client_rates: ClientRate[]
  client_retainers: ClientRetainer[]
}

export type TimeEntry = {
  id: string
  client_id: string
  project_id: string | null
  start_at: string
  end_at: string | null
  break_minutes: number
  description: string | null
  billable: boolean
  source: 'clock' | 'manual'
  locked: boolean
}

export type RoundingMode = 'nearest' | 'up'

export type Settings = {
  rounding_minutes: number
  rounding_mode: RoundingMode
  default_currency: string
  vat_percent: number
  business_name: string | null
  week_start: number
  timezone: string
}

export const DEFAULT_SETTINGS: Settings = {
  rounding_minutes: 0,
  rounding_mode: 'nearest',
  default_currency: 'ILS',
  vat_percent: 0,
  business_name: null,
  week_start: 0,
  timezone: 'Asia/Jerusalem',
}

export const CURRENCIES = ['ILS', 'USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY']

export const CLIENT_COLORS = [
  '#38bdf8', '#a78bfa', '#f472b6', '#fb923c', '#facc15', '#4ade80', '#2dd4bf', '#f87171',
]
