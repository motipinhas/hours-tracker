import { useCallback, useEffect, useState } from 'react'
import { getSettings, isMonthClosed, listClients, listEntriesBetween } from './api'
import { buildReport, type MonthReport } from './report'
import { addMonths, monthFromParam } from './time'
import type { Settings } from './types'

export type MonthReportState = {
  report: MonthReport | null
  settings: Settings | null
  closed: boolean
  error: string | null
  reload: () => Promise<void>
}

/** Loads everything a month report needs. `monthKey` is "YYYY-MM". */
export function useMonthReport(monthKey: string, clientId?: string | null): MonthReportState {
  const [report, setReport] = useState<MonthReport | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [closed, setClosed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const from = monthFromParam(monthKey)
    try {
      setError(null)
      const [s, clients, entries, isClosed] = await Promise.all([
        getSettings(),
        listClients(),
        listEntriesBetween(from, addMonths(from, 1)),
        isMonthClosed(from.getFullYear(), from.getMonth() + 1),
      ])
      const filtered = clientId ? entries.filter((e) => e.client_id === clientId) : entries
      setSettings(s)
      setClosed(isClosed)
      const visibleClients = clientId ? clients.filter((c) => c.id === clientId) : clients
      setReport(buildReport(filtered, visibleClients, s, `${monthKey}-01`))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [monthKey, clientId])

  useEffect(() => {
    setReport(null)
    reload()
  }, [reload])

  return { report, settings, closed, error, reload }
}
