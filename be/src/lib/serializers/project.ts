import { Prisma } from '@prisma/client'
import { isOverdue, isoDate } from '@/lib/format'

export const projectInclude = {
  customer: { select: { id: true, customerId: true, name: true, status: true } },
  branch: { select: { city: true } },
  services: { select: { sid: true, serviceName: true, capacity: true, status: true, serviceId: true, workOrders: { select: { id: true } } } },
  workOrders: { select: { id: true, category: true, statusId: true, contactDate: true, dueDate: true } },
  surveys: { select: { status: true } },
  documents: { select: { type: true, status: true } },
} satisfies Prisma.ProjectInclude

export type ProjectWithRelations = Prisma.ProjectGetPayload<{ include: typeof projectInclude }>

export function toProjectRow(p: ProjectWithRelations, managerName?: string | null) {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    site: p.site,
    status: p.status,
    progress: p.progress,
    startDate: isoDate(p.startDate),
    dueDate: isoDate(p.dueDate),
    completedAt: isoDate(p.completedAt),
    description: p.description,
    managerId: p.managerId,
    manager: managerName || null,
    customer: p.customer,
    branch: p.branch?.city || null,
    serviceCount: p.services.length,
    serviceNames: [...new Set(p.services.map((s) => s.serviceName))],
    workOrderCount: p.workOrders.length,
    activeWorkOrders: p.workOrders.filter((w) => w.statusId !== 'done').length,
    surveyCount: p.surveys.length,
    documentCount: p.documents.length,
    missingDocuments: ['QUO', 'PO', 'MSA', 'FAB'].filter((t) => !p.documents.some((d) => d.type === t && d.status !== 'batal')),
    // Project terlambat = ada work order yang belum DONE dan sudah melewati tenggat WO.
    overdue: p.status !== 'selesai' && p.status !== 'batal' && p.workOrders.some((w) => isOverdue(w.dueDate, w.statusId, ['done'])),
    lateWorkOrders: p.workOrders.filter((w) => isOverdue(w.dueDate, w.statusId, ['done'])).length,
    priority: p.workOrders.some((w) => w.category === 'PEMASANGAN BARU' && w.statusId !== 'done') ? 'High' : 'Medium',
    // Tahap delivery 13 langkah (docs/index.html) diturunkan dari kondisi project.
    stage: p.stage,
  }
}
