import Link from 'next/link'

/** Halaman tidak ditemukan di dalam shell aplikasi. */
export default function NotFound() {
  return (
    <div className="card" style={{ maxWidth: 560, margin: '40px auto' }}>
      <div className="cb">
        <h3 style={{ marginTop: 0 }}>Halaman tidak ditemukan</h3>
        <p className="mu" style={{ marginTop: 6 }}>Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.</p>
        <Link className="btn pri" href="/beranda/ringkasan" style={{ marginTop: 12, display: 'inline-block' }}>
          Kembali ke Beranda
        </Link>
      </div>
    </div>
  )
}
