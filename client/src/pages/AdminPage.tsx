import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../store/auth'

type Config = { labels: any; quests: any; steps: any; messages: any }

export default function AdminPage() {
  const { isAdmin } = useAuth()
  const [config, setConfig] = useState<Config | null>(null)
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/admin/config').then((r) => { setConfig(r.data); setRaw(JSON.stringify(r.data, null, 2)) }).catch(() => setError('You need admin access.'))
  }, [])

  async function save() {
    try {
      const parsed = JSON.parse(raw)
      await api.post('/admin/config', parsed)
      alert('Saved!')
    } catch (e: any) {
      alert('Invalid JSON: ' + e.message)
    }
  }

  if (!isAdmin) return <div className="text-red-600">Admin only. Login as admin@example.com</div>

  return (
    <div className="space-y-4">
      <h2 className="font-semibold">Admin Config</h2>
      {error && <div className="text-red-600">{error}</div>}
      <p className="text-sm text-gray-600">Edit labels, quests, steps, and messages below in a simple JSON format.</p>
      <textarea className="w-full h-96 border rounded p-2 font-mono text-sm" value={raw} onChange={(e) => setRaw(e.target.value)} />
      <button className="bg-brand-green text-white px-3 py-2 rounded" onClick={save}>Save</button>
      {config && (
        <div className="text-xs text-gray-500">Tip: Weekly quests small XP (~30), monthly higher XP (~150). Steps list drives the Plan page.</div>
      )}
    </div>
  )
}
