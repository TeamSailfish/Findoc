import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api } from './data'
import type { AuthUser } from './lib/types'
import { Loading } from './components/common'

interface AuthState {
  user: AuthUser | null
  ready: boolean
}

const AuthContext = createContext<AuthState>({ user: null, ready: false })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, ready: false })
  useEffect(() => {
    let alive = true
    void api.currentUser().then((user) => alive && setState({ user, ready: true }))
    const off = api.onAuthChange((user) => setState({ user, ready: true }))
    return () => {
      alive = false
      off()
    }
  }, [])
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <div className="container"><Loading /></div>
  if (!user) return <Navigate to={`/dang-nhap?sau=${encodeURIComponent(loc.pathname)}`} replace />
  return <>{children}</>
}
