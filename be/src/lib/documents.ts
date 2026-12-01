import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { isoDate, titleCase } from '@/lib/format'

const include = {
  project: { select: { id: true, code: true, name: true, site: true, customer: { select: { name: true, customerId: true } } } },
  workOrder: { select: { id: true, number: true, category: true, serviceName: true, capacity: true, installationAddress: true, service: { select: { sid: true, serviceName: true } } } },
  creator: { select: { name: true } },
} satisfies Prisma.DocumentInclude

export type DocRow = Prisma.DocumentGetPayload<{ include: typeof include }>

export type DocFile = { id: string; name: string; mime: string; size: number; uploadedBy: string; at: string; dataUrl: string }
export type DocMeta = { source?: string; text?: string; updatedBy?: string; updatedAt?: string; files?: DocFile[] }

/** Isi `dataJson` menyimpan teks dokumen dan daftar lampiran hasil unggahan. */
export function parseMeta(dataJson: string | null | undefined): DocMeta {
  if (!dataJson) return {}
  try {
    const parsed = JSON.parse(dataJson) as DocMeta
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function toDocumentRow(d: DocRow) {
  const meta = parseMeta(d.dataJson)
  const files = (meta.files || []).map(({ dataUrl: _dataUrl, ...rest }) => rest)
  return {
    id: d.id,
    number: d.number,
    type: d.type,
    typeLabel: titleCase(d.type),
    status: d.status,
    version: d.version,
    date: isoDate(d.date),
    note: d.note,
    text: meta.text || '',
    files,
    fileCount: files.length,
    projectId: d.project.id,
    projectCode: d.project.code,
    projectName: d.project.name,
    site: d.project.site,
    customerName: d.project.customer.name,
    customerId: d.project.customer.customerId,
    workOrderId: d.workOrder?.id || null,
    workOrderNumber: d.workOrder?.number || null,
    category: d.workOrder?.category || null,
    serviceName: d.workOrder?.serviceName || null,
    capacity: d.workOrder?.capacity || null,
    sid: d.workOrder?.service?.sid || null,
    serviceLabel: d.workOrder?.service?.serviceName || null,
    installationAddress: d.workOrder?.installationAddress || null,
    creator: d.creator?.name || null,
  }
}

/** Id dokumen diambil dari segmen terakhir URL agar aman di Windows. */
export function documentIdFrom(request: Request): string {
  const parts = new URL(request.url).pathname.split('/').filter(Boolean)
  return parts[parts.length - 1] || ''
}

export async function findDocument(id: string) {
  return prisma.document.findUnique({ where: { id }, include })
}

export const DOCUMENT_INCLUDE = include
