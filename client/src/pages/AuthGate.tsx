import { useState } from 'react'
import { useAuth } from '../store/auth'

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { token, login, register } = useAuth()
  const [email, setEmail] = useState('admin@example.com')
  const [password, setPassword] = useState('admin123')

  if (token) return <>{children}</>
  return (
    <div className="max-w-sm mx-auto border rounded p-4 space-y-3">
      <h2 className="font-semibold">Login or Register</h2>
      <input className="border p-2 rounded w-full" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="border p-2 rounded w-full" placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <div className="flex gap-2">
        <button className="bg-brand-green text-white px-3 py-2 rounded" onClick={() => login(email, password)}>Login</button>
        <button className="px-3 py-2 rounded border" onClick={() => register(email, password)}>Register</button>
      </div>
    </div>
  )
}
