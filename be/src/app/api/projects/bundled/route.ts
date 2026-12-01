import { prisma } from '@/lib/db'
import { handle, requireUser } from '@/lib/api'
import { isoDate } from '@/lib/format'

export const dynamic = 'force-dynamic'

const TEAM_IDS = ['TEK', 'KOM', 'INF', 'OPS', 'GEN']

/**
 * Data ringkas satu project untuk seluruh tab detail (index.html: 11 tab).
 * Satu request → semua tab langsung terisi.
 */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const id = new URL(request.url).searchParams.get('id') || ''
    if (!id) return { ok: false }
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, customerId: true } },
        workOrders: { select: { id: true, number: true, category: true, statusId: true, contactDate: true } },
        tasks: {
          include: { team: { select: { name: true } }, assignee: { select: { id: true, name: true } }, workOrder: { select: { id: true, number: true } } },
          orderBy: [{ contactDate: 'asc' }],
        },
        surveys: { include: { surveyor: { select: { name: true } } }, orderBy: { date: 'desc' } },
        documents: { orderBy: { date: 'desc' } },
        activities: { include: { user: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 30 },
        approvals: { include: { steps: { orderBy: { id: 'asc' } } }, orderBy: { date: 'desc' } },
        assets: { include: { assignments: { include: { user: { select: { name: true } } }, orderBy: { date: 'desc' }, take: 1 } } },
        events: { orderBy: { date: 'asc' } },
        tickets: { orderBy: { createdAt: 'desc' } },
      },
    })
    if (!project) return { ok: false }

    return {
      ok: true,
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
        site: project.site,
        status: project.status,
        stage: project.stage,
        priority: project.priority,
        progress: project.progress,
        startDate: isoDate(project.startDate),
        dueDate: isoDate(project.dueDate),
        customer: project.customer.name,
        workOrderTotal: project.workOrders.length,
        workOrderDone: project.workOrders.filter((w) => w.statusId === 'done').length,
      },
      workOrders: project.workOrders.map((w) => ({ id: w.id, number: w.number, category: w.category, statusId: w.statusId, date: isoDate(w.contactDate) })),
      tasks: project.tasks.map((t) => ({
        id: t.id,
        number: t.number,
        title: t.title,
        status: t.status,
        priority: t.priority,
        teamId: TEAM_IDS.includes(t.teamId) ? t.teamId : 'GEN',
        teamName: t.team.name,
        assignee: t.assignee,
        workOrderId: t.workOrder.id,
        workOrderNumber: t.workOrder.number,
        start: isoDate(t.contactDate),
        due: isoDate(t.dueDate),
      })),
      surveys: project.surveys.map((s) => ({ id: s.id, number: s.number, status: s.status, date: isoDate(s.date), surveyor: s.surveyor?.name || null })),
      documents: project.documents.map((d) => ({ id: d.id, number: d.number, type: d.type, status: d.status, date: isoDate(d.date), version: d.version })),
      assets: project.assets.map((a) => ({ id: a.id, code: a.code, name: a.name, category: a.category, status: a.status, holder: a.assignments[0]?.user?.name || null })),
      approvals: project.approvals.map((a) => ({ id: a.id, title: a.title, status: a.status, date: isoDate(a.date), steps: a.steps.map((s) => ({ name: s.name, status: s.status })) })),
      activities: project.activities.map((a) => ({ id: a.id, detail: a.detail, user: a.user.name, at: a.createdAt.toISOString() })),
      events: project.events.map((e) => ({ id: e.id, title: e.title, type: e.type, date: isoDate(e.date), time: e.time })),
      tickets: project.tickets.map((t) => ({ id: t.id, title: t.title, severity: t.severity, status: t.status })),
    }
  })
}
