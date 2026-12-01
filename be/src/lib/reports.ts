/**
 * Item 29 — Report registry: satu sumber daftar laporan kanonik.
 * Dipakai oleh GET /api/reports (validasi `type`), GET /api/reports/export,
 * dan bisa dirujuk UI / Asisten AI / sync spreadsheet.
 */

export const REPORTS = [
  { key: 'project', label: 'Performa Project', hint: 'KPI project, status, dan progres per project.' },
  { key: 'delivery', label: 'Performa Delivery', hint: 'Aging work order per kategori.' },
  { key: 'task', label: 'Task & Beban Kerja', hint: 'Beban kerja per divisi dan pengguna.' },
  { key: 'approval', label: 'Approval', hint: 'Lead time keputusan approval.' },
  { key: 'customer', label: 'Customer', hint: 'Project, layanan, dan work order per pelanggan.' },
  { key: 'document', label: 'Dokumen', hint: 'Kelengkapan QUO / PO / MSA / FAB.' },
  { key: 'asset', label: 'Aset', hint: 'Register aset dan kondisinya.' },
  { key: 'audit', label: 'Log Aktivitas', hint: 'Jejak audit seluruh perubahan data.' },
] as const

export type ReportKey = (typeof REPORTS)[number]['key']

export const DEFAULT_REPORT: ReportKey = 'project'

export function isReportKey(value: string | null | undefined): value is ReportKey {
  return Boolean(value) && REPORTS.some((r) => r.key === value)
}

export function reportLabel(key: string): string {
  return REPORTS.find((r) => r.key === key)?.label || key
}

export const EXPORT_FORMATS = ['csv', 'json'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

/** CSV aman (RFC 4180): quote bila mengandung koma/quote/newline. */
export function toCsv(headers: string[], rows: (string | number)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const text = v === null || v === undefined ? '' : String(v)
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [headers.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\r\n')
}
