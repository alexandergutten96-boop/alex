import { Link, Outlet } from 'react-router-dom'

function App() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="border-b sticky top-0 z-10 bg-white">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-4 py-3">
          <Link to="/" className="text-xl font-bold text-brand-green">FinQuest</Link>
          <nav className="flex gap-3 text-sm">
            <Link className="px-3 py-1 rounded hover:bg-green-50" to="/dashboard">Dashboard</Link>
            <Link className="px-3 py-1 rounded hover:bg-green-50" to="/entries">Entries</Link>
            <Link className="px-3 py-1 rounded hover:bg-green-50" to="/quests">Quests</Link>
            <Link className="px-3 py-1 rounded hover:bg-green-50" to="/savings">Savings</Link>
            <Link className="px-3 py-1 rounded hover:bg-green-50" to="/plan">Plan</Link>
            <Link className="px-3 py-1 rounded hover:bg-green-50" to="/admin">Admin</Link>
          </nav>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}

export default App
