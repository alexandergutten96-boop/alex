import { useEffect, useState } from 'react'
import api from '../lib/api'
import AuthGate from './AuthGate'

type Entry = { id: number; type: 'job_income' | 'other_income' | 'expense'; amount: number; description: string; date: string }

export default function EntriesPage() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [form, setForm] = useState({ type: 'job_income' as Entry['type'], amount: '', description: '', date: new Date().toISOString().slice(0, 10) })

  function load() {
    api.get('/entries').then((res) => setEntries(res.data))
  }

  useEffect(() => { load() }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const amount = parseFloat(form.amount)
    if (!amount || amount <= 0) return
    await api.post('/entries', { ...form, amount })
    setForm({ ...form, amount: '' })
    load()
  }

  return (
    <AuthGate>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <form onSubmit={submit} className="p-4 border rounded-lg space-y-3">
        <h2 className="font-semibold">Add Entry</h2>
        <div className="grid grid-cols-2 gap-2">
          <select className="border p-2 rounded" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Entry['type'] })}>
            <option value="job_income">Job Income</option>
            <option value="other_income">Other Income</option>
            <option value="expense">Expense</option>
          </select>
          <input className="border p-2 rounded" type="number" placeholder="Amount (NOK)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </div>
        <input className="border p-2 rounded w-full" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <input className="border p-2 rounded w-full" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        <button className="bg-brand-green text-white px-3 py-2 rounded">Add</button>
      </form>
      <div className="p-4 border rounded-lg">
        <h2 className="font-semibold mb-2">This Month</h2>
        <ul className="space-y-2">
          {entries.map((e) => (
            <li key={e.id} className="flex justify-between border rounded p-2">
              <div className="capitalize">{e.type.replace('_', ' ')}</div>
              <div className="text-gray-500">{e.description}</div>
              <div className="font-semibold">{e.amount.toFixed(2)} NOK</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
    </AuthGate>
  )
}
