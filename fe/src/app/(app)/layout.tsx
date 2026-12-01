'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth'
import { Shell } from '@/components/shell'
import { AiBot } from '@/components/ai-bot'

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!user) router.replace('/login')
  }, [user, router])

  if (!user) {
    return (
      <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', color: 'var(--mut)' }}>Mengalihkan ke halaman masuk…</div>
    )
  }
  return (
    <Shell>
      {children}
      <AiBot />
    </Shell>
  )
}
