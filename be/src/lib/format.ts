import { prisma } from './db'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function fmtDate(value: Date | string | null | undefined, locale = 'id'): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const months = locale === 'id' ? MONTHS_ID : MONTHS
  return `${String(d.getUTCDate()).padStart(2, '0')} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function fmtDateTime(value: Date | string | null | undefined): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  return `${fmtDate(d)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** Tenggat bawaan work order (hari) bila pengguna tidak mengisi tanggal. */
export const DEFAULT_WO_DAYS = 14

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86400000)
}

export function isoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

export function parseInputDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!m) return null
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
}

export function monthLabel(month: number): string {
  return MONTHS_ID[month - 1] || ''
}

/** Ordered status names, used for labels in lists. */
export const STATUS_ORDER: Record<string, number> = { done: 0, progress: 1, menunggu_approval: 2, revisi: 3, draft: 4 }

export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

export function nextSequence(prefix: string, existing: string[], pad = 3): string {
  let max = 0
  const re = new RegExp(`^${prefix}-(\\d+)$`)
  for (const value of existing) {
    const m = re.exec(value)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `${prefix}-${String(max + 1).padStart(pad, '0')}`
}

export async function nextProjectCode(): Promise<string> {
  const rows = await prisma.project.findMany({ select: { code: true } })
  return nextSequence('PRJ-2026', rows.map((r) => r.code))
}

export async function nextWorkOrderNumber(date: Date, branchCode = '3174'): Promise<string> {
  const year = date.getUTCFullYear()
  const month = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][date.getUTCMonth()]
  const prefix = `WO/${branchCode}/${year}/${month}/`
  const rows = await prisma.workOrder.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } })
  const max = rows.reduce((acc, r) => Math.max(acc, Number(r.number.slice(prefix.length)) || 0), 0)
  return `${prefix}${String(max + 1).padStart(4, '0')}`
}

export async function nextDocNumber(type: string, current: string[]): Promise<string> {
  const numbers = current.filter((n) => n.startsWith(`${type}/`))
  let max = 0
  for (const n of numbers) {
    const m = /(\d+)$/.exec(n)
    if (m) max = Math.max(max, Number(m[1]))
  }
  const now = new Date()
  return `${type}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${String(max + 1).padStart(4, '0')}`
}

export const PRIORITY_ORDER: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 }

/** Same date semantics as index.html: overdue when due < today, unless the record is already closed. */
export function isOverdue(dueDate: Date | string | null | undefined, status?: string | null, closed: string[] = ['done', 'selesai', 'cancelled', 'batal']): boolean {
  if (!dueDate) return false
  if (status && closed.includes(status)) return false
  const today = new Date()
  const d = dueDate instanceof Date ? dueDate : new Date(dueDate)
  return d.getTime() < Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
}

/** Display name for a work-order status id. */
export const STATUS_LABEL: Record<string, string> = {
  done: 'DONE',
  progress: 'PROGRESS',
  menunggu_approval: 'MENUNGGU APPROVAL',
  draft: 'DRAFT',
  revisi: 'REVISI',
}

export const TASK_STATUS_LABEL: Record<string, string> = {
  todo: 'To Do',
  progress: 'In Progress',
  blocked: 'Blocked',
  in_review: 'In Review',
  done: 'Done',
}
