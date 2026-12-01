export type DemoAccount = { email: string; role: string; desc: string }

export const DEMO_PASSWORD = 'rapid123'

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'admin@rapid.net.id', role: 'Admin', desc: 'Akses penuh, konfigurasi sistem & pengguna' },
  { email: 'director@rapid.net.id', role: 'Director', desc: 'Melihat seluruh data, menyetujui approval' },
  { email: 'manager@rapid.net.id', role: 'Manager', desc: 'Kelola project, work order, task & dokumen' },
  { email: 'staff@rapid.net.id', role: 'Staff', desc: 'Kerjakan task, isi survey, unggah bukti' },
]
