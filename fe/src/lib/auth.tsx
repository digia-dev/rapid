'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { api } from './api'
import type { Role } from './format'
import { homeForRole } from './mobile-home'

export type User = { id: string; name: string; email: string; role: Role; branchId: string | null; branchName: string | null }

export type LoginOptions = { redirect?: boolean }

type MeResponse = { user: User; pendingApprovals: number }

type Toast = { id: number; message: string; sub?: string; type: 'ok' | 'err' | 'warn' | 'info' }

type AuthContextValue = {
  user: User | null
  loading: boolean
  pendingApprovals: number
  refreshMe: () => Promise<void>
  login: (email: string, password: string, options?: LoginOptions) => Promise<User>
  logout: () => Promise<void>
  toast: (message: string, type?: Toast['type'], sub?: string) => void
  toasts: Toast[]
  dismissToast: (id: number) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

let toastSeq = 1

export function AuthProvider({ children, initialUser }: { children: React.ReactNode; initialUser: User | null }) {
  const [user, setUser] = useState<User | null>(initialUser)
  const [loading, setLoading] = useState(false)
  const [pendingApprovals, setPendingApprovals] = useState(0)
  const [toasts, setToasts] = useState<Toast[]>([])
  const router = useRouter()
  const pathname = usePathname()

  const refreshMe = useCallback(async () => {
    try {
      const me = await api.get<MeResponse>('/api/auth/me')
      setUser(me.user)
      setPendingApprovals(me.pendingApprovals)
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    if (!initialUser) return
    refreshMe()
  }, [initialUser, refreshMe])

  useEffect(() => {
    if (!initialUser) return
    const timer = setInterval(refreshMe, 60000)
    return () => clearInterval(timer)
  }, [initialUser, refreshMe])

  useEffect(() => {
    if (initialUser && pathname === '/login') router.replace(homeForRole(initialUser.role))
  }, [initialUser, pathname, router])

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    (message: string, type: Toast['type'] = 'ok', sub?: string) => {
      const id = toastSeq++
      setToasts((list) => [...list, { id, message, sub, type }])
      setTimeout(() => dismissToast(id), 3800)
    },
    [dismissToast],
  )

  const login = useCallback(
    async (email: string, password: string, options: LoginOptions = {}) => {
      setLoading(true)
      try {
        const result = await api.post<{ user: User }>('/api/auth/login', { email, password })
        setUser(result.user)
        if (options.redirect !== false) {
          router.replace(homeForRole(result.user.role))
          router.refresh()
        }
        return result.user
      } finally {
        setLoading(false)
      }
    },
    [router],
  )

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout')
    setUser(null)
    router.replace('/login')
    router.refresh()
  }, [router])

  const value = useMemo(
    () => ({ user, loading, pendingApprovals, refreshMe, login, logout, toast, toasts, dismissToast }),
    [user, loading, pendingApprovals, refreshMe, login, logout, toast, toasts, dismissToast],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return ctx
}
