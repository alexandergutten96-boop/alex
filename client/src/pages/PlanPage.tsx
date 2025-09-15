import { useEffect, useState } from 'react'
import api from '../lib/api'
import AuthGate from './AuthGate'

type Step = { id: string; title: string }

export default function PlanPage() {
  const [steps, setSteps] = useState<Step[]>([])
  const [done, setDone] = useState<string[]>([])

  function load() {
    api.get('/steps').then((r) => { setSteps(r.data.steps); setDone(r.data.completed) })
  }
  useEffect(() => { load() }, [])

  async function toggle(stepId: string, value: boolean) {
    await api.post('/steps/toggle', { stepId, done: value })
    load()
  }

  return (
    <AuthGate>
    <div className="space-y-4">
      <h2 className="font-semibold">Step-by-step Plan</h2>
      <ul className="space-y-2">
        {steps.map((s) => {
          const checked = done.includes(s.id)
          return (
            <li key={s.id} className="flex items-center justify-between border rounded p-2">
              <div>{s.title}</div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={checked} onChange={(e) => toggle(s.id, e.target.checked)} />
                {checked ? 'Completed' : 'Mark done'}
              </label>
            </li>
          )
        })}
      </ul>
    </div>
    </AuthGate>
  )
}
