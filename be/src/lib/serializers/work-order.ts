import { Prisma } from '@prisma/client'
import { isOverdue, isoDate, titleCase } from '@/lib/format'
import type { VendorRef } from '@/lib/vendor'

export const woInclude = {
  status: true,
  service: { select: { sid: true, cid: true, customer: { select: { id: true, name: true } } } },
  project: { select: { id: true, code: true, site: true, customer: { select: { id: true, name: true } } } },
  tasks: { select: { status: true, teamId: true } },
} satisfies Prisma.WorkOrderInclude

export type WoWithRelations = Prisma.WorkOrderGetPayload<{ include: typeof woInclude }>

/** `vendor` (item 16) di-resolve terpisah dari vendorId/vendorCode supaya serializer tetap murni. */
/**
 * Judul WO yang fokus pada nama layanan (bukan nomor):
 * "RapidIX + GGC 20Gbps — PT IOSYS MEDIA DATA · Jakarta (Upgrade)".
 */
export function workOrderTitle(wo: {
  serviceName: string
  capacity?: string | null
  category: string
  project: { site: string; customer: { name: string } }
}): string {
  const service = [wo.serviceName, wo.capacity].filter(Boolean).join(' ')
  return `${service} — ${wo.project.customer.name} · ${wo.project.site} (${titleCase(wo.category)})`
}

export function toWorkOrderRow(wo: WoWithRelations, vendor: VendorRef | null = null) {
  return {
    id: wo.id,
    number: wo.number,
    title: workOrderTitle(wo),
    date: isoDate(wo.contactDate),
    dueDate: isoDate(wo.dueDate),
    category: wo.category,
    categoryLabel: titleCase(wo.category),
    serviceName: wo.serviceName,
    serviceType: wo.serviceType,
    capacity: wo.capacity,
    sid: wo.service?.sid || null,
    customerId: wo.project.customer.id,
    customerName: wo.project.customer.name,
    cid: wo.service?.cid || null,
    projectId: wo.project.id,
    projectCode: wo.project.code,
    site: wo.project.site,
    statusId: wo.statusId,
    statusName: wo.status.name,
    statusColor: wo.status.color,
    picName: wo.picName,
    installationAddress: wo.installationAddress,
    activeDate: wo.activeDate,
    notes: wo.notes,
    vendorCode: vendor?.code || wo.vendorCode || null,
    vendorId: vendor && vendor.matchedBy === 'code' ? vendor.id : null,
    vendorName: vendor && vendor.matchedBy === 'code' ? vendor.name : null,
    vendorMatch: vendor?.matchedBy || null,
    teamIds: [...new Set(wo.tasks.map((t) => t.teamId))],
    taskTotal: wo.tasks.length,
    taskDone: wo.tasks.filter((t) => t.status === 'done').length,
    overdue: isOverdue(wo.dueDate, wo.statusId, ['done']),
  }
}
