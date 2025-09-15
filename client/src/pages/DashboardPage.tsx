import { useEffect, useState } from 'react'
import api from '../lib/api'
import { Pie, PieChart, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import AuthGate from './AuthGate'

type DashboardData = { monthKey: string; income: number; expenses: number; xp: number; level: number }

const COLORS = ['#10b981', '#ef4444']

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null)

  useEffect(() => {
    api.get('/dashboard').then((res) => setData(res.data)).catch(() => setData({ monthKey: '', income: 0, expenses: 0, xp: 0, level: 1 }))
  }, [])

  const chartData = [
    { name: 'Income', value: data?.income || 0 },
    { name: 'Expenses', value: data?.expenses || 0 },
  ]

  return (
    <AuthGate>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="p-4 border rounded-lg">
        <h2 className="font-semibold mb-2">Income vs Expenses ({data?.monthKey})</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={chartData} dataKey="value" label>
                {chartData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="p-4 border rounded-lg flex flex-col items-center justify-center">
        <div className="text-3xl font-bold">Level {data?.level ?? 1}</div>
        <div className="text-sm text-gray-500">XP: {data?.xp ?? 0} / {(data?.level ?? 1) * 100}</div>
      </div>
    </div>
    </AuthGate>
  )
}
