/** Label laporan — sumber tunggal untuk halaman indeks, detail, dan navigasi. */

export const REPORT_LABELS: Record<string, string> = {
  project: 'Performa Project',
  delivery: 'Performa Delivery',
  task: 'Task & Beban Kerja',
  approval: 'Approval',
  customer: 'Customer',
  document: 'Dokumen',
  asset: 'Aset',
  audit: 'Log Aktivitas',
}

/** Laporan yang ditampilkan di halaman indeks, lengkap dengan ringkasan singkat. */
export const REPORT_CATALOG = [
  { key: 'project', hint: 'KPI project, status, dan progres per project.' },
  { key: 'delivery', hint: 'Aging work order per kategori.' },
  { key: 'task', hint: 'Beban kerja per divisi dan pengguna.' },
  { key: 'approval', hint: 'Lead time keputusan approval.' },
  { key: 'customer', hint: 'Project, layanan, dan work order per pelanggan.' },
  { key: 'document', hint: 'Kelengkapan QUO / PO / MSA / FAB.' },
  { key: 'asset', hint: 'Register aset dan kondisinya.' },
  { key: 'audit', hint: 'Jejak audit seluruh perubahan data.' },
] as const

/** Terjemahkan nilai mentah laporan (status, tanggal ISO, angka besar) agar konsisten dibaca. */
export function formatValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'number') return value.toLocaleString('id-ID')
  return escapeIsoDate(value)
}

function escapeIsoDate(text: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(text)
  if (!iso) return text
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  return `${iso[3]} ${months[Number(iso[2]) - 1]} ${iso[1]}`
}
