import { Prisma } from '@prisma/client'
import { isOverdue, isoDate } from '@/lib/format'

export const taskInclude = {
  team: { select: { name: true } },
  assignee: { select: { id: true, name: true } },
  workOrder: { select: { number: true, category: true, project: { select: { code: true, site: true, customer: { select: { name: true } } } } } },
} satisfies Prisma.TaskInclude

/** Judul task tanpa prefiks divisi seperti "[TEK]" — divisi sudah ditampilkan di kolom/badge. */
export function stripTeamTag(title: string): string {
  return title.replace(/^\s*\[(TEK|KOM|INF|OPS|GEN|TEKNIK|KOMERSIAL)\]\s*/i, '').trim()
}

export type TaskWithRelations = Prisma.TaskGetPayload<{ include: typeof taskInclude }>

export function toTaskRow(t: TaskWithRelations) {
  return {
    id: t.id,
    number: t.number,
    title: stripTeamTag(t.title),
    description: t.description,
    status: t.status,
    priority: t.priority,
    teamId: t.teamId,
    teamName: t.team.name,
    assignee: t.assignee,
    workOrderId: t.workOrderId,
    workOrderNumber: t.workOrder.number,
    category: t.workOrder.category,
    projectCode: t.workOrder.project.code,
    site: t.workOrder.project.site,
    customerName: t.workOrder.project.customer.name,
    contactDate: isoDate(t.contactDate),
    dueDate: isoDate(t.dueDate),
    overdue: isOverdue(t.dueDate, t.status, ['done', 'cancelled']),
    evidence: t.evidence,
  }
}
