import { create } from 'zustand'
import api, { setAuthToken } from '../lib/api'

type AuthState = {
  token: string | null
  isAdmin: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => void
}

export const useAuth = create<AuthState>((set) => ({
  token: null,
  isAdmin: false,
  async login(email, password) {
    const res = await api.post('/auth/login', { email, password })
    const { token, isAdmin } = res.data
    setAuthToken(token)
    localStorage.setItem('token', token)
    set({ token, isAdmin: !!isAdmin })
  },
  async register(email, password) {
    const res = await api.post('/auth/register', { email, password })
    const { token } = res.data
    setAuthToken(token)
    localStorage.setItem('token', token)
    set({ token, isAdmin: false })
  },
  logout() {
    setAuthToken(null)
    localStorage.removeItem('token')
    set({ token: null, isAdmin: false })
  },
}))

// bootstrap stored token
const saved = localStorage.getItem('token')
if (saved) {
  setAuthToken(saved)
  useAuth.setState({ token: saved })
}
