import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import DashboardPage from './pages/DashboardPage'
import EntriesPage from './pages/EntriesPage'
import QuestsPage from './pages/QuestsPage'
import SavingsPage from './pages/SavingsPage'
import PlanPage from './pages/PlanPage'
import AdminPage from './pages/AdminPage'

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'entries', element: <EntriesPage /> },
      { path: 'quests', element: <QuestsPage /> },
      { path: 'savings', element: <SavingsPage /> },
      { path: 'plan', element: <PlanPage /> },
      { path: 'admin', element: <AdminPage /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
