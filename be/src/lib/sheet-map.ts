/**
 * Item 21–23 — satu sumber pemetaan `entity → kolom` untuk export/import Spreadsheet.
 * Export menulis kolom sesuai urutan di sini; import membaca kolom yang sama.
 * `__id` (id server) dan `__syncedAt` (updatedAt saat export) dikelola terpisah oleh endpoint
 * sheets (`SHEET_META_COLUMNS`) bukan di daftar kolom data — tanpa duplikasi header.
 */

export type SheetField = {
  key: string
  label: string
  /** 'id' = relasi; export menulis nilai kunci, import mengabaikannya. */
  type: 'string' | 'number' | 'date' | 'boolean' | 'id' | 'readonly'
  editable?: boolean
}

export type SheetEntity = {
  key: string
  label: string
  fields: SheetField[]
}

const f = (key: string, label: string, type: SheetField['type'] = 'string'): SheetField => ({ key, label, type })

export const SHEET_META_COLUMNS = ['__id', '__syncedAt'] as const
export const SHEET_STATUS_COLUMN = '__status' as const

export const SHEET_ENTITIES: Record<string, SheetEntity> = {
  work_order: {
    key: 'work_order',
    label: 'Work Order',
    fields: [
      f('number', 'Nomor WO', 'readonly'),
      f('projectCode', 'Kode Project', 'readonly'),
      f('customerName', 'Pelanggan', 'readonly'),
      f('site', 'Site', 'readonly'),
      f('category', 'Kategori'),
      f('serviceName', 'Layanan'),
      f('serviceType', 'Tipe Layanan'),
      f('capacity', 'Kapasitas'),
      f('sid', 'SID', 'readonly'),
      f('statusId', 'Status'),
      f('picName', 'PIC'),
      f('phone', 'Telepon'),
      f('installationAddress', 'Alamat Instalasi'),
      f('activeDate', 'Tanggal Aktif', 'date'),
      f('vendorCode', 'Kode Vendor'),
      f('notes', 'Catatan'),
    ],
  },
  task: {
    key: 'task',
    label: 'Task',
    fields: [
      f('number', 'Nomor Task', 'readonly'),
      f('title', 'Judul'),
      f('workOrderNumber', 'Nomor WO', 'readonly'),
      f('projectCode', 'Kode Project', 'readonly'),
      f('teamId', 'Divisi'),
      f('assigneeName', 'PIC', 'readonly'),
      f('status', 'Status'),
      f('priority', 'Prioritas'),
      f('contactDate', 'Tanggal Mulai', 'date'),
      f('dueDate', 'Tenggat', 'date'),
      f('description', 'Deskripsi'),
      f('evidence', 'Bukti'),
    ],
  },
  document: {
    key: 'document',
    label: 'Dokumen',
    fields: [
      f('number', 'Nomor Dokumen', 'readonly'),
      f('type', 'Tipe'),
      f('projectCode', 'Kode Project', 'readonly'),
      f('customerName', 'Pelanggan', 'readonly'),
      f('workOrderNumber', 'Nomor WO', 'readonly'),
      f('status', 'Status'),
      f('version', 'Versi', 'number'),
      f('date', 'Tanggal', 'date'),
      f('note', 'Catatan'),
    ],
  },
  customer: {
    key: 'customer',
    label: 'Customer',
    fields: [
      f('customerId', 'Customer ID', 'readonly'),
      f('name', 'Nama'),
      f('alias', 'Alias'),
      f('site', 'Site'),
      f('status', 'Status'),
      f('industry', 'Industri'),
      f('branchId', 'Cabang', 'id'),
      f('npwp', 'NPWP'),
      f('picName', 'PIC'),
      f('picPhone', 'Telepon PIC'),
      f('note', 'Catatan'),
    ],
  },
  asset: {
    key: 'asset',
    label: 'Aset',
    fields: [
      f('code', 'Kode Aset', 'readonly'),
      f('name', 'Nama'),
      f('category', 'Kategori'),
      f('brand', 'Merek'),
      f('model', 'Model'),
      f('serial', 'Serial'),
      f('status', 'Status'),
      f('condition', 'Kondisi'),
      f('location', 'Lokasi'),
      f('branchId', 'Cabang', 'id'),
      f('value', 'Nilai', 'number'),
      f('acquiredAt', 'Tanggal Perolehan', 'date'),
    ],
  },
  vendor: {
    key: 'vendor',
    label: 'Vendor',
    fields: [
      f('code', 'Kode Vendor', 'readonly'),
      f('name', 'Nama'),
      f('category', 'Kategori'),
      f('contact', 'Kontak'),
      f('email', 'Email'),
      f('phone', 'Telepon'),
      f('status', 'Status'),
    ],
  },
}

export type SheetEntityKey = keyof typeof SHEET_ENTITIES

/** Nama entity yang diterima API (termasuk alias Indonesia yang mungkin dikirim Apps Script). */
export const SHEET_ALIASES: Record<string, SheetEntityKey> = {
  work_order: 'work_order',
  wo: 'work_order',
  workorder: 'work_order',
  'work order': 'work_order',
  task: 'task',
  document: 'document',
  dokumen: 'document',
  customer: 'customer',
  pelanggan: 'customer',
  asset: 'asset',
  aset: 'asset',
  vendor: 'vendor',
}

export function resolveEntity(value: string | null | undefined): SheetEntity | null {
  if (!value) return null
  const key = SHEET_ALIASES[value.trim().toLowerCase()]
  return key ? SHEET_ENTITIES[key] : null
}

/** Kolom tampilan untuk sheet (meta + status + kolom data). */
export function sheetColumns(entity: SheetEntity): string[] {
  return [...SHEET_META_COLUMNS, SHEET_STATUS_COLUMN, ...entity.fields.map((field) => field.key)]
}

/** Kolom yang boleh ditulis balik dari sheet (melewati readonly/id). */
export function writableFields(entity: SheetEntity): SheetField[] {
  return entity.fields.filter((field) => field.type !== 'readonly' && field.type !== 'id')
}
