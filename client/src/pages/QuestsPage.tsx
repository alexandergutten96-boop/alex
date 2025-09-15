import { useEffect, useState } from 'react'
import api from '../lib/api'
import AuthGate from './AuthGate'

type Quest = { id: number; kind: 'weekly' | 'monthly'; title: string; description: string; isCompleted: number; xpReward: number }

export default function QuestsPage() {
  const [quests, setQuests] = useState<Quest[]>([])
  const [switchForm, setSwitchForm] = useState({ current: '', next: '' })

  function load() { api.get('/quests').then((res) => setQuests(res.data)) }
  useEffect(() => { load() }, [])

  async function complete(id: number) {
    await api.post(`/quests/${id}/complete`)
    load()
  }

  async function add(kind: 'weekly' | 'monthly') {
    const title = prompt('Quest title?') || ''
    const description = prompt('Description?') || ''
    const xpReward = kind === 'monthly' ? 150 : 30
    if (!title || !description) return
    await api.post('/quests', { kind, title, description, xpReward })
    load()
  }

  async function saveSwitch(e: React.FormEvent) {
    e.preventDefault()
    const current = parseFloat(switchForm.current)
    const next = parseFloat(switchForm.next)
    if (isNaN(current) || isNaN(next)) return
    await api.post('/savings/switch-provider', { current, next })
    alert('Savings added to your plan!')
    setSwitchForm({ current: '', next: '' })
  }

  return (
    <AuthGate>
    <div className="space-y-6">
      <div className="flex gap-2">
        <button className="bg-brand-green text-white px-3 py-2 rounded" onClick={() => add('weekly')}>Add Weekly Quest</button>
        <button className="bg-brand-green text-white px-3 py-2 rounded" onClick={() => add('monthly')}>Add Monthly Quest</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {quests.map((q) => (
          <div key={q.id} className="border rounded p-3">
            <div className="text-xs uppercase text-gray-500">{q.kind}</div>
            <div className="font-semibold">{q.title}</div>
            <div className="text-sm text-gray-600">{q.description}</div>
            <div className="flex items-center justify-between mt-2">
              <div>XP: {q.xpReward}</div>
              <button disabled={!!q.isCompleted} onClick={() => complete(q.id)} className={`px-3 py-1 rounded ${q.isCompleted ? 'bg-gray-300' : 'bg-brand-green text-white'}`}>
                {q.isCompleted ? 'Completed' : 'Complete'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={saveSwitch} className="border rounded p-4 space-y-3">
        <h3 className="font-semibold">Switch Provider Savings</h3>
        <div className="grid grid-cols-2 gap-2">
          <input className="border p-2 rounded" placeholder="Current monthly cost" value={switchForm.current} onChange={(e) => setSwitchForm({ ...switchForm, current: e.target.value })} />
          <input className="border p-2 rounded" placeholder="New monthly cost" value={switchForm.next} onChange={(e) => setSwitchForm({ ...switchForm, next: e.target.value })} />
        </div>
        <button className="bg-brand-green text-white px-3 py-2 rounded">Calculate & Add Savings</button>
      </form>
    </div>
    </AuthGate>
  )
}
