import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { isoDate, parseInputDate, PRIORITY_ORDER, TASK_STATUS_LABEL } from '@/lib/format'
import { assertCan, logActivity } from '@/lib/queries'
import { toProjectRow } from '@/lib/serializers/project'

/** ID project dari params route (fallback: segmen URL setelah /projects). */
async function requestParams(request: Request, context?: { params?: Promise<{ id: string }> }): Promise<{ id: string }> {
  try {
    const params = await context?.params
    if (params?.id) return { id: params.id }
  } catch {
    /* fallback ke URL */
  }
  const parts = new URL(request.url).pathname.split('/').filter(Boolean)
  return { id: parts[3] || '' }
}

export const dynamic = 'force-dynamic'

/** Status & stage mengikuti index.html; status work order tetap dari MDP (DONE/PROGRESS). */
const PROJECT_STATUSES = ['draft', 'submitted', 'review', 'waiting_approval', 'ready', 'scheduled', 'in_progress', 'on_hold', 'verification', 'completed', 'cancelled']
const PROJECT_STAGES = [
  'Request Received', 'Data Verification', 'Survey', 'Survey Review', 'Feasibility Review',
  'Document Preparation', 'Approval', 'Work Order', 'Scheduling', 'Execution', 'Verification', 'BAST', 'Completed',
]
const PROJECT_PRIORITIES = ['Critical', 'High', 'Medium', 'Low']

export async function GET(request: Request, _context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireUser(request)
    const { id } = await requestParams(request, _context)
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, customerId: true, name: true, status: true, alias: true, site: true } },
        branch: { select: { city: true, name: true, address: true } },
        services: { select: { sid: true, serviceName: true, capacity: true, status: true, serviceId: true, vlan: true, router: true, workOrders: { select: { id: true } } } },
        workOrders: { select: { id: true, category: true, statusId: true, contactDate: true, dueDate: true } },
        surveys: { select: { status: true } },
        documents: { select: { type: true, status: true } },
      },
    })
    if (!project) throw new HttpError(404, 'Project tidak ditemukan')
    const manager = project.managerId ? await prisma.user.findUnique({ where: { id: project.managerId }, select: { id: true, name: true } }) : null
    const base = toProjectRow(project, manager?.name)

    const [workOrders, tasks, surveys, documents, activities, approvals, assets] = await Promise.all([
      prisma.workOrder.findMany({ where: { projectId: id }, include: { status: true, tasks: { select: { status: true, teamId: true } } }, orderBy: { contactDate: 'desc' } }),
      prisma.task.findMany({ where: { projectId: id }, include: { team: { select: { name: true } }, assignee: { select: { id: true, name: true } }, workOrder: { select: { id: true, number: true } } }, orderBy: [{ contactDate: 'asc' }] }),
      prisma.survey.findMany({ where: { projectId: id }, include: { surveyor: { select: { name: true } } }, orderBy: { date: 'desc' } }),
      prisma.document.findMany({ where: { projectId: id }, orderBy: { date: 'desc' } }),
      prisma.activity.findMany({ where: { projectId: id }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 40 }),
      prisma.approval.findMany({ where: { projectId: id }, include: { steps: { orderBy: { id: 'asc' } }, requester: { select: { name: true } } }, orderBy: { date: 'desc' } }),
      prisma.asset.findMany({ where: { projectId: id }, include: { assignments: { include: { user: { select: { name: true } } }, orderBy: { date: 'desc' }, take: 1 } } }),
    ])

    return {
      ...base,
      priority: project.priority,
      stage: project.stage,
      statusOptions: PROJECT_STATUSES,
      stageOptions: PROJECT_STAGES,
      priorityOptions: PROJECT_PRIORITIES,
      customer: { ...base.customer, alias: project.customer.alias, site: project.customer.site },
      branchDetail: project.branch,
      services: project.services.map((s) => ({ id: s.sid, sid: s.sid, serviceId: s.serviceId, serviceName: s.serviceName, capacity: s.capacity, status: s.status, vlan: s.vlan, router: s.router, workOrderCount: s.workOrders.length })),
      workOrders: workOrders.map((w) => ({
        id: w.id,
        number: w.number,
        date: isoDate(w.contactDate),
        category: w.category,
        serviceName: w.serviceName,
        capacity: w.capacity,
        statusId: w.statusId,
        statusName: w.status.name,
        statusColor: w.status.color,
        taskTotal: w.tasks.length,
        taskDone: w.tasks.filter((t) => t.status === 'done').length,
        teams: [...new Set(w.tasks.map((t) => t.teamId))],
      })),
      tasks: tasks.map((t) => ({
        id: t.id,
        number: t.number,
        title: t.title,
        description: t.description,
        status: t.status,
        statusLabel: TASK_STATUS_LABEL[t.status] || t.status,
        priority: t.priority,
        priorityRank: PRIORITY_ORDER[t.priority] ?? 9,
        teamId: t.teamId,
        teamName: t.team.name,
        assignee: t.assignee,
        workOrderId: t.workOrder.id,
        workOrderNumber: t.workOrder.number,
        start: isoDate(t.contactDate),
        dueDate: isoDate(t.dueDate),
        evidence: t.evidence,
      })),
      surveys: surveys.map((s) => ({ id: s.id, number: s.number, status: s.status, date: isoDate(s.date), surveyor: s.surveyor?.name || null })),
      documents: documents.map((d) => ({ id: d.id, number: d.number, type: d.type, status: d.status, date: isoDate(d.date), version: d.version, note: d.note })),
      assets: assets.map((a) => ({ id: a.id, code: a.code, name: a.name, category: a.category, status: a.status, holder: a.assignments[0]?.user?.name || null })),
      activities: activities.map((a) => ({ id: a.id, action: a.action, detail: a.detail, user: a.user, at: a.createdAt.toISOString() })),
      approvals: approvals.map((a) => ({ id: a.id, title: a.title, status: a.status, requester: a.requester?.name || null, date: isoDate(a.date), steps: a.steps.map((s) => ({ name: s.name, status: s.status })) })),
      milestones: [
        { name: 'Survey selesai', date: isoDate(surveys[0]?.date || null), done: surveys.some((s) => s.status === 'approved') },
        { name: 'Work order diterbitkan', date: isoDate(workOrders[0]?.contactDate || null), done: workOrders.length > 0 },
        { name: 'Dokumen lengkap (QUO/PO/MSA/FAB)', date: null, done: ['QUO', 'PO', 'MSA', 'FAB'].every((t) => documents.some((d) => d.type === t)) },
        { name: 'Semua work order DONE', date: isoDate(project.completedAt), done: workOrders.length > 0 && workOrders.every((w) => w.statusId === 'done') },
      ],
      documentsStatus: ['QUO', 'PO', 'MSA', 'FAB'].map((type) => ({ type, status: documents.some((d) => d.type === type) ? 'tersedia' : 'belum' })),
    }
  })
}

/** Ubah status / prioritas / stage / manager / target selesai project. */
export async function PATCH(request: Request, _context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Project', 'update')
    const { id } = await requestParams(request, _context)
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const project = await prisma.project.findUnique({ where: { id } })
    if (!project) throw new HttpError(404, 'Project tidak ditemukan')
    if (typeof body.status === 'string' && !PROJECT_STATUSES.includes(body.status)) throw new HttpError(400, 'Status tidak valid')
    if (typeof body.priority === 'string' && !PROJECT_PRIORITIES.includes(body.priority)) throw new HttpError(400, 'Prioritas tidak valid')
    if (typeof body.stage === 'string' && !PROJECT_STAGES.includes(body.stage)) throw new HttpError(400, 'Stage tidak valid')
    const updated = await prisma.project.update({
      where: { id },
      data: {
        status: typeof body.status === 'string' ? body.status : undefined,
        priority: typeof body.priority === 'string' ? body.priority : undefined,
        stage: typeof body.stage === 'string' ? body.stage : undefined,
        managerId: typeof body.managerId === 'string' ? body.managerId : body.managerId === null ? null : undefined,
        dueDate: body.dueDate === null ? null : typeof body.dueDate === 'string' ? parseInputDate(body.dueDate) : undefined,
        description: typeof body.description === 'string' ? body.description : undefined,
        completedAt: body.status === 'completed' ? new Date() : undefined,
      },
    })
    const changes = Object.entries({ status: body.status, priority: body.priority, stage: body.stage }).filter(([, v]) => typeof v === 'string').map(([k, v]) => `${k} → ${v}`)
    await logActivity(user.id, id, 'PROJECT', `Memperbarui project ${project.code}${changes.length ? ` (${changes.join(', ')})` : ''}`)
    return { ok: true, status: updated.status, priority: updated.priority, stage: updated.stage }
  })
}
