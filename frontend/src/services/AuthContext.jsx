import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { AuthAPI, setUnauthorizedHandler, storage } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (storage.getToken() ? storage.getUser() : null))
  const [checking, setChecking] = useState(!!storage.getToken())

  const clear = useCallback(() => {
    storage.clear()
    setUser(null)
  }, [])

  // Validate a stored token once on start-up
  useEffect(() => {
    setUnauthorizedHandler(clear)
    if (!storage.getToken()) return
    AuthAPI.me()
      .then((r) => { setUser(r.data.user); storage.save(storage.getToken(), r.data.user) })
      .catch((e) => { if (e.response?.status === 401) clear() })
      .finally(() => setChecking(false))
  }, [clear])

  const login = useCallback(async (identifier, password) => {
    const r = await AuthAPI.login({ email: identifier, password })
    storage.save(r.data.token, r.data.user)
    setUser(r.data.user)
    return r.data.user
  }, [])

  const register = useCallback(async (payload) => {
    const r = await AuthAPI.register(payload)
    storage.save(r.data.token, r.data.user)
    setUser(r.data.user)
    return r.data.user
  }, [])

  const logout = useCallback(async () => {
    try { await AuthAPI.logout() } catch { /* token may already be invalid */ }
    clear()
  }, [clear])

  const value = useMemo(() => ({ user, checking, login, register, logout }), [user, checking, login, register, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
