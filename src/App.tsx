import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { useAuth } from './lib/auth'
import { isConfigured } from './lib/supabase'
import ClientEdit from './pages/ClientEdit'
import Clients from './pages/Clients'
import Clock from './pages/Clock'
import Entries from './pages/Entries'
import EntryEdit from './pages/EntryEdit'
import Login from './pages/Login'
import Placeholder from './pages/Placeholder'
import ReportPrint from './pages/ReportPrint'
import Reports from './pages/Reports'
import Settings from './pages/Settings'

export default function App() {
  const { session, loading } = useAuth()

  if (!isConfigured) {
    return (
      <div className="p-6 text-center text-slate-300">
        Supabase is not configured. Copy <code>.env.example</code> to <code>.env</code> and fill in your
        project URL and anon key.
      </div>
    )
  }
  if (loading) return <div className="p-6 text-center text-slate-400">Loading…</div>
  if (!session) return <Login />

  return (
    <BrowserRouter>
      <Routes>
        <Route path="reports/print" element={<ReportPrint />} />
        <Route element={<Layout />}>
          <Route index element={<Clock />} />
          <Route path="entries" element={<Entries />} />
          <Route path="entries/:id" element={<EntryEdit />} />
          <Route path="reports" element={<Reports />} />
          <Route path="clients" element={<Clients />} />
          <Route path="clients/:id" element={<ClientEdit />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Placeholder title="Not found" milestone="—" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
