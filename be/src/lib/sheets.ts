import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { tolerateMissing, tolerateMissingWrite, withNewModel } from '@/lib/safe'
import { sheetColumns, writableFields, type SheetEntity } from '@/lib/sheet-map'

/**
 * Item 21–25 — fondasi nyata sinkronisasi Spreadsheet (bukan mock).
 * Export → JSON/rows agar Apps Script menulis ke sheet; import → idempoten per `__id`,
 * konflik eksplisit bila `__syncedAt` payload lebih lama dari `updatedAt` DB.
 */

export type SheetRow = Record<string, string | number | boolean | null>

export type SheetConflict = { id: string; reason: string; field?: string; sheetValue?: unknown; dbValue?: unknown }

const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null)

/** Baca satu entity → baris siap tulis ke sheet. */
export async function exportEntity(entity: SheetEntity, limit = 5000): Promise<SheetRow[]> {
  const rows: SheetRow[] = []
  if (entity.key === 'work_order') {
    const data = await prisma.workOrder.findMany({
      include: { status: true, project: { select: { code: true, site: true, customer: { select: { name: true } } } }, service: { select: { sid: true } } },
      orderBy: { contactDate: 'desc' },
      take: limit,
    })
    for (const w of data) {
      rows.push({
        __id: w.id,
        __syncedAt: iso(w.updatedAt),
        __status: 'synced',
        number: w.number,
        projectCode: w.project.code,
        customerName: w.project.customer.name,
        site: w.project.site,
        category: w.category,
        serviceName: w.serviceName,
        serviceType: w.serviceType,
        capacity: w.capacity,
        sid: w.service?.sid || null,
        statusId: w.statusId,
        picName: w.picName,
        phone: w.phone,
        installationAddress: w.installationAddress,
        activeDate: w.activeDate,
        vendorCode: w.vendorCode,
        notes: w.notes,
      })
    }
  } else if (entity.key === 'task') {
    const data = await prisma.task.findMany({
      include: { team: { select: { name: true } }, assignee: { select: { name: true } }, workOrder: { select: { number: true, project: { select: { code: true } } } } },
      orderBy: [{ createdAt: 'desc' }],
      take: limit,
    })
    for (const t of data) {
      rows.push({
        __id: t.id,
        __syncedAt: iso(t.updatedAt),
        __status: 'synced',
        number: t.number,
        title: t.title,
        workOrderNumber: t.workOrder.number,
        projectCode: t.workOrder.project.code,
        teamId: t.teamId,
        assigneeName: t.assignee?.name || null,
        status: t.status,
        priority: t.priority,
        contactDate: iso(t.contactDate),
        dueDate: iso(t.dueDate),
        description: t.description,
        evidence: t.evidence,
      })
    }
  } else if (entity.key === 'document') {
    const data = await prisma.document.findMany({
      include: { project: { select: { code: true, customer: { select: { name: true } } } }, workOrder: { select: { number: true } } },
      orderBy: { date: 'desc' },
      take: limit,
    })
    for (const d of data) {
      rows.push({
        __id: d.id,
        __syncedAt: iso(d.createdAt),
        __status: 'synced',
        number: d.number,
        type: d.type,
        projectCode: d.project.code,
        customerName: d.project.customer.name,
        workOrderNumber: d.workOrder?.number || null,
        status: d.status,
        version: d.version,
        date: iso(d.date),
        note: d.note,
      })
    }
  } else if (entity.key === 'customer') {
    const data = await prisma.customer.findMany({ orderBy: { name: 'asc' }, take: limit })
    for (const c of data) {
      rows.push({
        __id: c.id,
        __syncedAt: iso(c.createdAt),
        __status: 'synced',
        customerId: c.customerId,
        name: c.name,
        alias: c.alias,
        site: c.site,
        status: c.status,
        industry: c.industry,
        branchId: c.branchId,
        npwp: c.npwp,
        picName: c.picName,
        picPhone: c.picPhone,
        note: c.note,
      })
    }
  } else if (entity.key === 'asset') {
    const data = await prisma.asset.findMany({ orderBy: { code: 'asc' }, take: limit })
    for (const a of data) {
      rows.push({
        __id: a.id,
        __syncedAt: iso(a.createdAt),
        __status: 'synced',
        code: a.code,
        name: a.name,
        category: a.category,
        brand: a.brand,
        model: a.model,
        serial: a.serial,
        status: a.status,
        condition: a.condition,
        location: a.location,
        branchId: a.branchId,
        value: a.value,
        acquiredAt: iso(a.acquiredAt),
      })
    }
  } else if (entity.key === 'vendor') {
    const data = await prisma.vendor.findMany({ orderBy: { code: 'asc' }, take: limit })
    for (const v of data) {
      rows.push({ __id: v.id, __syncedAt: iso(new Date()), __status: 'synced', code: v.code, name: v.name, category: v.category, contact: v.contact, email: v.email, phone: v.phone, status: v.status })
    }
  }
  return rows
}

export function exportPayload(entity: SheetEntity, rows: SheetRow[]) {
  return { entity: entity.key, label: entity.label, columns: sheetColumns(entity), rows, generatedAt: new Date().toISOString() }
}

/** Cocokkan nilai dari sheet ke tipe kolom sebelum update. */
function coerce(field: { type: string }, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return null
  if (field.type === 'number') {
    const n = Number(String(value).replace(/[^\d.-]/g, ''))
    return Number.isFinite(n) ? Math.trunc(n) : null
  }
  if (field.type === 'boolean') return value === true || /^(true|1|ya|yes)$/i.test(String(value))
  if (field.type === 'date') {
    const text = String(value).trim()
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
    const d = new Date(text)
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
  }
  return String(value).trim()
}

export type ImportOutcome = { applied: number; skipped: number; conflicts: SheetConflict[]; changedIds: string[] }

/**
 * Import idempoten:
 *  - baris tanpa `__id` → dilewati (pembuatan record hanya lewat form aplikasi),
 *  - `__id` tidak dikenal → konflik "unknown-id",
 *  - bila setiap `__syncedAt` payload < `updatedAt` DB → konflik "stale" (jangan menimpa diam-diam),
 *  - baris tanpa perubahan → skipped, tidak ada tulis.
 */
export async function importEntity(entity: SheetEntity, incoming: SheetRow[]): Promise<ImportOutcome> {
  const fields = writableFields(entity)
  const outcome: ImportOutcome = { applied: 0, skipped: 0, conflicts: [], changedIds: [] }

  for (const row of incoming) {
    const id = typeof row.__id === 'string' ? row.__id.trim() : ''
    if (!id) {
      outcome.skipped += 1
      continue
    }
    const current = await loadCurrent(entity, id)
    if (!current) {
      outcome.conflicts.push({ id, reason: 'unknown-id' })
      continue
    }
    const syncedAt = typeof row.__syncedAt === 'string' ? new Date(row.__syncedAt) : null
    if (!syncedAt || Number.isNaN(syncedAt.getTime())) {
      outcome.conflicts.push({ id, reason: 'missing-syncedAt' })
      continue
    }
    const currentUpdated = new Date(current.__syncedAt)

    // Hanya kolom yang memang dikirim (Apps Script mengirim baris utuh; sel kosong = null).
    const patch: Record<string, unknown> = {}
    for (const field of fields) {
      if (!(field.key in row)) continue
      const next = coerce(field, row[field.key])
      if (next === current.values[field.key]) continue
      patch[field.key] = next
    }

    if (!Object.keys(patch).length) {
      outcome.skipped += 1
      continue
    }
    if (syncedAt.getTime() < currentUpdated.getTime()) {
      outcome.conflicts.push({ id, reason: 'stale', field: Object.keys(patch)[0], sheetValue: row[Object.keys(patch)[0]], dbValue: current.values[Object.keys(patch)[0]] })
      continue
    }
    // Kolom readonly selalu bersih dari patch karena writableFields.
    await savePatch(entity, id, patch)
    outcome.applied += 1
    outcome.changedIds.push(id)
  }
  return outcome
}

async function loadCurrent(entity: SheetEntity, id: string): Promise<{ __syncedAt: string; values: SheetRow } | null> {
  let values: SheetRow | null = null
  let updatedAt: Date | null = null
  if (entity.key === 'work_order') {
    const w = await prisma.workOrder.findUnique({ where: { id } })
    if (w) {
      updatedAt = w.updatedAt
      values = { category: w.category, serviceName: w.serviceName, serviceType: w.serviceType, capacity: w.capacity, statusId: w.statusId, picName: w.picName, phone: w.phone, installationAddress: w.installationAddress, activeDate: w.activeDate, vendorCode: w.vendorCode, notes: w.notes }
    }
  } else if (entity.key === 'task') {
    const t = await prisma.task.findUnique({ where: { id } })
    if (t) {
      updatedAt = t.updatedAt
      values = { title: t.title, teamId: t.teamId, status: t.status, priority: t.priority, contactDate: t.contactDate ? t.contactDate.toISOString().slice(0, 10) : null, dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null, description: t.description, evidence: t.evidence }
    }
  } else if (entity.key === 'customer') {
    const c = await prisma.customer.findUnique({ where: { id } })
    if (c) {
      updatedAt = c.createdAt
      values = { name: c.name, alias: c.alias, site: c.site, status: c.status, industry: c.industry, npwp: c.npwp, picName: c.picName, picPhone: c.picPhone, note: c.note }
    }
  } else if (entity.key === 'asset') {
    const a = await prisma.asset.findUnique({ where: { id } })
    if (a) {
      updatedAt = a.createdAt
      values = { name: a.name, category: a.category, brand: a.brand, model: a.model, serial: a.serial, status: a.status, condition: a.condition, location: a.location, value: a.value, acquiredAt: a.acquiredAt ? a.acquiredAt.toISOString().slice(0, 10) : null }
    }
  } else if (entity.key === 'document') {
    const d = await prisma.document.findUnique({ where: { id } })
    if (d) {
      updatedAt = d.createdAt
      values = { type: d.type, status: d.status, version: d.version, date: d.date.toISOString().slice(0, 10), note: d.note }
    }
  } else if (entity.key === 'vendor') {
    const v = await prisma.vendor.findUnique({ where: { id } })
    if (v) {
      updatedAt = new Date()
      values = { name: v.name, category: v.category, contact: v.contact, email: v.email, phone: v.phone, status: v.status }
    }
  }
  if (!values) return null
  return { __syncedAt: (updatedAt || new Date()).toISOString(), values }
}

async function savePatch(entity: SheetEntity, id: string, patch: Record<string, unknown>): Promise<void> {
  if (entity.key === 'work_order') await prisma.workOrder.update({ where: { id }, data: patch as Prisma.WorkOrderUpdateInput })
  else if (entity.key === 'task') {
    const data = { ...patch } as Record<string, unknown>
    if ('dueDate' in data) data.dueDate = data.dueDate ? new Date(`${data.dueDate}T00:00:00Z`) : null
    if ('contactDate' in data) data.contactDate = data.contactDate ? new Date(`${data.contactDate}T00:00:00Z`) : null
    await prisma.task.update({ where: { id }, data: data as Prisma.TaskUpdateInput })
  } else if (entity.key === 'customer') await prisma.customer.update({ where: { id }, data: patch as Prisma.CustomerUpdateInput })
  else if (entity.key === 'asset') {
    const data = { ...patch } as Record<string, unknown>
    if ('acquiredAt' in data) data.acquiredAt = data.acquiredAt ? new Date(`${data.acquiredAt}T00:00:00Z`) : null
    await prisma.asset.update({ where: { id }, data: data as Prisma.AssetUpdateInput })
  } else if (entity.key === 'document') {
    const data = { ...patch } as Record<string, unknown>
    if ('date' in data) data.date = data.date ? new Date(`${data.date}T00:00:00Z`) : new Date()
    await prisma.document.update({ where: { id }, data: data as Prisma.DocumentUpdateInput })
  } else if (entity.key === 'vendor') await prisma.vendor.update({ where: { id }, data: patch as Prisma.VendorUpdateInput })
}

/** Catat log sync (tabel SyncLog; gagal diam-diam bila belum dimigrasi). */
export async function writeSyncLog(entry: {
  entity: string
  direction: 'export' | 'import' | 'config'
  status: 'success' | 'partial' | 'failed'
  applied?: number
  skipped?: number
  conflicts?: number
  message?: string | null
  userId?: string | null
}): Promise<void> {
  await tolerateMissingWrite(() =>
    withNewModel('syncLog', (delegate) =>
      delegate.create({
        data: {
          id: `SYN${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
          entity: entry.entity,
          direction: entry.direction,
          status: entry.status,
          applied: entry.applied || 0,
          skipped: entry.skipped || 0,
          conflicts: entry.conflicts || 0,
          message: entry.message || null,
          userId: entry.userId || null,
        },
      }),
    ),
  )
}

export async function readSyncLog(limit = 20) {
  return tolerateMissing(
    () => withNewModel('syncLog', (delegate) => delegate.findMany({ orderBy: { createdAt: 'desc' }, take: limit })),
    [],
  ) as Promise<{ id: string; entity: string; direction: string; status: string; applied: number; skipped: number; conflicts: number; message: string | null; userId: string | null; createdAt: Date }[]>
}
