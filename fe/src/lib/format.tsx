export type Role = 'Admin' | 'Director' | 'Manager' | 'Staff'

export const MODULES = ['Dashboard', 'Project', 'Task', 'Survey', 'Work Order', 'Documents', 'Customers', 'Assets', 'Reports', 'Settings'] as const
export const ACTIONS = ['read', 'create', 'update', 'delete', 'submit', 'approve', 'export', 'generate'] as const
export type Action = (typeof ACTIONS)[number]
export type PermissionMatrix = Record<string, Record<string, boolean>>

const all = (actions: Action[]) => Object.fromEntries(ACTIONS.map((a) => [a, actions.includes(a)]))

/**
 * Cermin dari `be/src/lib/permissions.ts`. Ubah keduanya bersamaan:
 * UI memakai matriks ini untuk menampilkan tombol, backend memakainya untuk menolak permintaan.
 */
export const DEFAULT_PERMISSIONS: Record<Role, PermissionMatrix> = {
  Admin: Object.fromEntries(MODULES.map((m) => [m, all([...ACTIONS])])),
  Director: Object.fromEntries(MODULES.map((m) => [m, all(m === 'Documents' ? ['read', 'approve', 'export', 'delete'] : ['read', 'approve', 'export'])])),
  Manager: Object.fromEntries(
    MODULES.map((m) => [m, all(m === 'Documents' ? ['read', 'create', 'update', 'delete', 'submit', 'approve', 'export', 'generate'] : ['read', 'create', 'update', 'submit', 'approve', 'export', 'generate'])]),
  ),
  Staff: Object.fromEntries(MODULES.map((m) => [m, all(['read', 'create', 'update', 'submit', 'export'])])),
}

export function can(role: string | null | undefined, module: string, action: string): boolean {
  if (!role) return false
  return Boolean(DEFAULT_PERMISSIONS[role as Role]?.[module]?.[action])
}

/** Transisi status work order yang diizinkan backend untuk role tertentu. */
const WORK_ORDER_TRANSITIONS: Record<string, string[]> = {
  draft: ['progress', 'done'],
  progress: ['done', 'menunggu_approval'],
  menunggu_approval: ['progress', 'done', 'revisi'],
  revisi: ['progress', 'draft'],
  done: [],
}

export function canMoveWorkOrder(role: string | null | undefined, from: string, to: string): boolean {
  if (!(WORK_ORDER_TRANSITIONS[from] || []).includes(to)) return false
  if (to === 'done') return can(role, 'Work Order', 'update') || can(role, 'Work Order', 'approve')
  return can(role, 'Work Order', 'update')
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function fmtDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(`${value.length === 10 ? `${value}T00:00:00Z` : value}`)
  if (Number.isNaN(d.getTime())) return '—'
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function fmtShort(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(`${value.length === 10 ? `${value}T00:00:00Z` : value}`)
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]}`
}

export function fmtDateTime(value?: string | Date | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function relTime(value?: string | Date | null): string {
  if (!value) return '—'
  const d = new Date(value)
  const diff = Date.now() - d.getTime()
  if (diff < 60e3) return 'baru saja'
  if (diff < 3600e3) return `${Math.floor(diff / 60e3)} menit lalu`
  if (diff < 86400e3) return `${Math.floor(diff / 3600e3)} jam lalu`
  if (diff < 7 * 86400e3) return `${Math.floor(diff / 86400e3)} hari lalu`
  return fmtDate(d.toISOString())
}

export function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Tenggat bawaan work order (hari) — sama dengan DEFAULT_WO_DAYS di backend. */
export const DEFAULT_WO_DAYS = 14

/** Tanggal ISO (YYYY-MM-DD) setelah n hari dari tanggal dasar. */
export function addDays(iso: string, days: number): string {
  const base = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(base.getTime())) return iso
  return new Date(base.getTime() + days * 86400000).toISOString().slice(0, 10)
}

export const TASK_STATUS_LABEL: Record<string, string> = {
  todo: 'To Do',
  progress: 'In Progress',
  blocked: 'Blocked',
  in_review: 'In Review',
  done: 'Done',
}

export function titleCase(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

export const STATUS_CLS: Record<string, string> = {
  done: 'green',
  progress: 'solid',
  menunggu_approval: 'yellow',
  draft: 'gray',
  revisi: 'orange',
  selesai: 'green',
  aktif: 'solid',
  ditahan: 'orange',
  batal: 'red',
  Active: 'green',
  Dismantle: 'red',
  Suspend: 'yellow',
  Unknown: 'gray',
  available: 'green',
  assigned: 'solid',
  maintenance: 'yellow',
  borrowed: 'purple',
  damaged: 'red',
  issued: 'green',
  selesai_doc: 'green',
  pending: 'yellow',
  draft_doc: 'gray',
  approved: 'green',
  rejected: 'red',
  submitted: 'blue',
  todo: 'gray',
  in_review: 'purple',
  blocked: 'red',
  Prospect: 'blue',
  Inactive: 'gray',
}

export function statusCls(status?: string | null): string {
  if (!status) return 'gray'
  return STATUS_CLS[status] || 'gray'
}

export const PRIORITY: Record<string, { icon: string; color: string }> = {
  Critical: { icon: 'chevrons-up', color: '#C9372C' },
  High: { icon: 'chevron-up', color: '#E56910' },
  Medium: { icon: 'minus', color: '#E2A300' },
  Low: { icon: 'chevron-down', color: '#2898BD' },
}

export const CATEGORY_COLORS: Record<string, string> = {
  'PEMASANGAN BARU': '#0C66E4',
  UPGRADE: '#22A06B',
  DOWNGRADE: '#8270DB',
  TRIAL: '#E2A300',
  DISMANTLE: '#C9372C',
  ISOLIR: '#C9372C',
  BOD: '#E56910',
  RELOKASI: '#1D9AAA',
  'PERUBAHAN LAYANAN': '#6E5DC6',
  'RE-AKTIVASI': '#2898BD',
}

export function categoryColor(category?: string | null): string {
  return CATEGORY_COLORS[String(category || '').toUpperCase()] || '#5E6C84'
}

export const TEAMS = [
  { id: 'TEK', name: 'Tim Teknik', desc: 'Instalasi, patching, aktivasi perangkat dan jaringan.' },
  { id: 'KOM', name: 'Tim Komersial', desc: 'Order kapasitas ke vendor, koordinasi interkoneksi.' },
  { id: 'INF', name: 'Tim Infrastruktur', desc: 'Penarikan jalur, rack, dan pekerjaan fisik data center.' },
  { id: 'OPS', name: 'Tim Operasional', desc: 'Pengawasan operasional dan serah terima.' },
  { id: 'GEN', name: 'Umum', desc: 'Task umum yang tidak terikat divisi.' },
]

export function teamName(id?: string | null): string {
  return TEAMS.find((t) => t.id === id)?.name || id || '—'
}

export const WORKFLOW_STEPS = ['Permintaan', 'Project', 'Survey', 'Dokumen (QUO/PO/MSA/FAB)', 'Work Order', 'Task Divisi (TEK/KOM/INF/OPS)', 'Aktivasi & Verifikasi', 'DONE / BAST']

export function initials(name?: string | null): string {
  return String(name || '?')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

const AV_COLORS = ['#0C66E4', '#22A06B', '#C9372C', '#8270DB', '#E56910', '#1D9AAA', '#5E6C84', '#B8860B']

export function avatarColor(key?: string | null): string {
  const text = String(key || '')
  let hash = 0
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AV_COLORS[hash % AV_COLORS.length]
}

export function idr(value?: number | null): string {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`
}

export function compactNumber(value?: number | null): string {
  const n = Number(value || 0)
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`
  return String(n)
}

/** Label status work order — dipakai filter, badge, popup, dan ringkasan. */
export const WORK_ORDER_STATUSES = [
  { value: 'done', label: 'DONE' },
  { value: 'progress', label: 'PROGRESS' },
  { value: 'menunggu_approval', label: 'MENUNGGU APPROVAL' },
  { value: 'revisi', label: 'REVISI' },
  { value: 'draft', label: 'DRAFT' },
] as const

export const WORK_ORDER_STATUS_LABEL: Record<string, string> = Object.fromEntries(
  WORK_ORDER_STATUSES.map((s) => [s.value, s.label]),
)

export const STAGE_ID: Record<string, string> = {
  'Request Received': 'Permintaan',
  'Data Verification': 'Verifikasi Data',
  Survey: 'Survei',
  'Survey Review': 'Review Survei',
  'Feasibility Review': 'Kajian Kelayakan',
  'Document Preparation': 'Dokumen',
  Approval: 'Persetujuan',
  'Work Order': 'Work Order',
  Scheduling: 'Penjadwalan',
  Execution: 'Pelaksanaan',
  Verification: 'Verifikasi',
  BAST: 'BAST',
  Completed: 'Selesai',
}

/** Label stage project untuk ditampilkan (kode API tetap bahasa Inggris). */
export function stageLabel(stage?: string | null): string {
  return (stage && STAGE_ID[stage]) || stage || '—'
}

