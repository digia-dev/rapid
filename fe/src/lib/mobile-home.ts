'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth'

/** Tujuan pertama setelah login, per peran (mobile: monitoring). */
export const ROLE_HOME: Record<string, string> = {
  Staff: '/project/mywork',
  Manager: '/project/board',
  Director: '/beranda/ringkasan',
  Admin: '/beranda/ringkasan',
}

export function homeForRole(role?: string | null): string {
  return (role && ROLE_HOME[role]) || '/beranda/ringkasan'
}

/**
 * Halaman `/beranda/ringkasan` tetap jadi anchor, tetapi di mobile peran lapangan
 * diarahkan ke halamannya sendiri sekali per sesi (tidak memaksa setiap kembali).
 */
export function useRoleLanding(enabled = true) {
  const { user } = useAuth()
  const router = useRouter()
  const [landed, setLanded] = useState(false)

  useEffect(() => {
    if (!enabled || !user || landed) return
    setLanded(true)
    if (window.innerWidth > 960) return
    const target = homeForRole(user.role)
    if (target !== '/beranda/ringkasan' && !sessionStorage.getItem('mdp.landed')) {
      sessionStorage.setItem('mdp.landed', '1')
      router.replace(target)
    }
  }, [enabled, landed, router, user])
}
