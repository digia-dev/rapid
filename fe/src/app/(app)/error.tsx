'use client'

import { useEffect } from 'react'

/**
 * Batas kesalahan untuk halaman di dalam shell. Tanpa ini, kegagalan render
 * hanya menghasilkan area konten kosong tanpa penjelasan.
 */
export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('MDP page error:', error)
  }, [error])

  return (
    <div className="card" style={{ maxWidth: 640, margin: '40px auto' }}>
      <div className="cb">
        <h3 style={{ marginTop: 0 }}>Halaman gagal dimuat</h3>
        <p className="mu" style={{ marginTop: 6 }}>
          Data atau tampilan halaman ini tidak dapat ditampilkan. Coba muat ulang; jika terus terjadi, laporkan ke admin beserta pesan di bawah.
        </p>
        <pre className="note" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{error.message}</pre>
        <button className="btn pri" onClick={reset} style={{ marginTop: 12 }}>
          Muat ulang halaman
        </button>
      </div>
    </div>
  )
}
