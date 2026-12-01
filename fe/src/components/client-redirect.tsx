'use client'

import { useEffect } from 'react'

/** Redirect sisi klien untuk rute lama (tanpa reset state sesi). */

export function ClientRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to)
  }, [to])
  return (
    <div style={{ minHeight: '40vh', display: 'grid', placeItems: 'center', color: 'var(--mut)' }}>Mengalihkan…</div>
  )
}
