import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { isOverdue, isoDate, STATUS_LABEL, TASK_STATUS_LABEL, titleCase } from '@/lib/format'
import { nextStatuses } from '@/lib/permissions'
import { resolveVendor, vendorMapByCode } from '@/lib/vendor'
import { workOrderTitle } from '@/lib/serializers/work-order'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireUser(_request)
    const { id } = await params
    const wo = await prisma.workOrder.findUnique({
      where: { id },
      include: {
        status: true,
        service: { include: { service: true } },
        project: { select: { id: true, code: true, name: true, site: true, description: true, progress: true, status: true, customer: { select: { id: true, name: true, customerId: true, alias: true } } } },
        creator: { select: { id: true, name: true } },
        tasks: { include: { team: { select: { name: true } }, assignee: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
        documents: { orderBy: { date: 'desc' } },
        surveys: { include: { surveyor: { select: { name: true } } }, orderBy: { date: 'desc' } },
        comments: { include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
        assignments: { include: { asset: { select: { id: true, code: true, name: true } }, user: { select: { id: true, name: true } } }, orderBy: { date: 'desc' } },
        approvals: { include: { steps: { orderBy: { id: 'asc' } } }, orderBy: { date: 'desc' } },
      },
    })
    if (!wo) throw new HttpError(404, 'Work order tidak ditemukan')
    const projectSite = wo.project.site
    const customerName = wo.project.customer.name
    const vendor = resolveVendor(wo, await vendorMapByCode())

    return {
      id: wo.id,
      number: wo.number,
      title: workOrderTitle({ serviceName: wo.serviceName, capacity: wo.capacity, category: wo.category, project: { site: projectSite, customer: { name: customerName } } }),
      date: isoDate(wo.contactDate),
      dueDate: isoDate(wo.dueDate),
      overdue: isOverdue(wo.dueDate, wo.statusId, ['done']),
      category: wo.category,
      categoryLabel: titleCase(wo.category),
      status: { id: wo.statusId, name: wo.status.name, color: wo.status.color },
      serviceName: wo.serviceName,
      serviceType: wo.serviceType,
      capacity: wo.capacity,
      installationAddress: wo.installationAddress,
      picName: wo.picName,
      phone: wo.phone,
      vendorCode: wo.vendorCode,
      vendorId: vendor && vendor.matchedBy === 'code' ? vendor.id : null,
      vendorName: vendor && vendor.matchedBy === 'code' ? vendor.name : null,
      vendorMatch: vendor?.matchedBy || null,
      activeDate: wo.activeDate,
      notes: wo.notes,
      creator: wo.creator,
      project: {
        id: wo.project.id,
        code: wo.project.code,
        name: wo.project.name,
        site: wo.project.site,
        status: wo.project.status,
        progress: wo.project.progress,
        description: wo.project.description,
      },
      customer: wo.project.customer,
      service: wo.service
        ? {
            sid: wo.service.sid,
            cid: wo.service.cid,
            serviceId: wo.service.serviceId,
            serviceLabel: wo.service.service.name,
            serviceName: wo.service.serviceName,
            capacity: wo.service.capacity,
            status: wo.service.status,
            vlan: wo.service.vlan,
            router: wo.service.router,
            bgpNeighbor: wo.service.bgpNeighbor,
            asn: wo.service.asn,
          }
        : null,
      tasks: wo.tasks.map((t) => ({
        id: t.id,
        number: t.number,
        title: t.title,
        description: t.description,
        teamId: t.teamId,
        teamName: t.team.name,
        status: t.status,
        statusLabel: TASK_STATUS_LABEL[t.status] || t.status,
        priority: t.priority,
        assignee: t.assignee,
        contactDate: isoDate(t.contactDate),
        dueDate: isoDate(t.dueDate),
        evidence: t.evidence,
      })),
      documents: wo.documents.map((d) => ({ id: d.id, number: d.number, type: d.type, status: d.status, date: isoDate(d.date), version: d.version })),
      surveys: wo.surveys.map((s) => ({ id: s.id, number: s.number, status: s.status, date: isoDate(s.date), surveyor: s.surveyor?.name || null })),
      assets: wo.assignments.map((a) => ({ id: a.id, asset: a.asset, user: a.user, note: a.note, date: isoDate(a.date) })),
      comments: wo.comments.map((c) => ({ id: c.id, body: c.body, author: c.author, createdAt: c.createdAt })),
      approvals: wo.approvals.map((a) => ({ id: a.id, title: a.title, status: a.status, date: isoDate(a.date), steps: a.steps.map((s) => ({ name: s.name, status: s.status })) })),
      transitions: nextStatuses(wo.statusId).map((s) => ({ id: s, label: STATUS_LABEL[s] })),
    }
  })
}
