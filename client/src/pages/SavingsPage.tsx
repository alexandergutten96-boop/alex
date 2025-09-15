import { useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import AuthGate from './AuthGate'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type Plan = {
  monthlyAmount: number
  yearlyAmount: number
  emergencyBufferTarget: number
  largeBufferTarget: number
  retirementMonthlyContribution: number
  age: number | null
  retirementAge: number | null
}

export default function SavingsPage() {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [form, setForm] = useState<Partial<Plan>>({})

  useEffect(() => { api.get('/savings').then((r) => { setPlan(r.data); setForm(r.data || {}) }).catch(() => {}) }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const parsed: any = { ...form }
    for (const k of ['monthlyAmount','yearlyAmount','emergencyBufferTarget','largeBufferTarget','retirementMonthlyContribution']) {
      if (parsed[k] !== undefined && parsed[k] !== null) parsed[k] = Number(parsed[k])
    }
    await api.post('/savings', parsed)
    const r = await api.get('/savings')
    setPlan(r.data); setForm(r.data || {})
  }

  const projection = useMemo(() => {
    const months = 12 * ((form.retirementAge ?? plan?.retirementAge ?? 65) - (form.age ?? plan?.age ?? 30))
    const monthly = (form.retirementMonthlyContribution ?? plan?.retirementMonthlyContribution ?? 0) + (form.monthlyAmount ?? plan?.monthlyAmount ?? 0)
    const rate = 0.07 / 12
    const data: { month: number; total: number }[] = []
    let total = 0
    for (let i = 1; i <= Math.max(0, months); i++) {
      total = total * (1 + rate) + monthly
      if (i % 12 === 0) data.push({ month: i / 12, total: Math.round(total) })
    }
    return data
  }, [form, plan])

  return (
    <AuthGate>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={save} className="border rounded p-4 space-y-3">
        <h2 className="font-semibold">Savings Plan</h2>
        <div className="grid grid-cols-2 gap-2">
          <input className="border p-2 rounded" placeholder="Monthly amount (NOK)" value={form.monthlyAmount ?? ''} onChange={(e) => setForm({ ...form, monthlyAmount: Number(e.target.value) })} />
          <input className="border p-2 rounded" placeholder="Yearly amount (auto)" value={form.yearlyAmount ?? (Number(form.monthlyAmount ?? plan?.monthlyAmount ?? 0) * 12)} onChange={(e) => setForm({ ...form, yearlyAmount: Number(e.target.value) })} />
          <input className="border p-2 rounded" placeholder="Emergency buffer target" value={form.emergencyBufferTarget ?? ''} onChange={(e) => setForm({ ...form, emergencyBufferTarget: Number(e.target.value) })} />
          <input className="border p-2 rounded" placeholder="Large buffer target" value={form.largeBufferTarget ?? ''} onChange={(e) => setForm({ ...form, largeBufferTarget: Number(e.target.value) })} />
          <input className="border p-2 rounded" placeholder="Retirement monthly contribution" value={form.retirementMonthlyContribution ?? ''} onChange={(e) => setForm({ ...form, retirementMonthlyContribution: Number(e.target.value) })} />
          <input className="border p-2 rounded" placeholder="Current age" value={form.age ?? ''} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} />
          <input className="border p-2 rounded" placeholder="Retirement age" value={form.retirementAge ?? ''} onChange={(e) => setForm({ ...form, retirementAge: Number(e.target.value) })} />
        </div>
        <button className="bg-brand-green text-white px-3 py-2 rounded">Save</button>
      </form>

      <div className="border rounded p-4">
        <h2 className="font-semibold">Projection to Retirement</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={projection}>
              <XAxis dataKey="month" tickFormatter={(y) => `${y}y`} />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="total" stroke="#10b981" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
    </AuthGate>
  )
}
