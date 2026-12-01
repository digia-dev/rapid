import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate, isOverdue } from '@/lib/format'
import { loadMeta, paginate } from '@/lib/queries'
import { DEFAULT_PERMISSIONS, DATA_SCOPE, type Role } from '@/lib/permissions'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const params = searchParams(request.url)
    const [projects, workOrders, tasks, surveys, documents, approvals, activities, customers] = await Promise.all([
      prisma.project.findMany({ include: { customer: { select: { name: true } } } }),
      prisma.workOrder.findMany({ include: { status: true, tasks: { select: { status: true, teamId: true } }, project: { select: { customer: { select: { name: true } } } } }, orderBy: { contactDate: 'desc' } }),
      prisma.task.findMany({ include: { team: { select: { name: true } } } }),
      prisma.survey.findMany({ include: { surveyor: { select: { name: true } } }, orderBy: { date: 'desc' } }),
      prisma.document.findMany({ orderBy: { date: 'desc' } }),
      prisma.approval.findMany({ include: { steps: { orderBy: { id: 'asc' }, include: { decider: { select: { name: true } } } }, requester: { select: { name: true } } }, orderBy: { date: 'desc' } }),
      prisma.activity.findMany({ include: { user: { select: { name: true } }, project: { select: { code: true } } }, orderBy: { createdAt: 'desc' }, take: 12 }),
      prisma.customer.findMany({ select: { id: true, name: true, status: true } }),
    ])

    const projectRows = projects.map((p) => ({ p, wos: workOrders.filter((w) => w.projectId === p.id) }))
    const statusCounts = ['done', 'progress', 'menunggu_approval', 'revisi', 'draft'].map((id) => ({
      id,
      count: workOrders.filter((w) => w.statusId === id).length,
    }))

    const monthly = new Map<string, { created: number; done: number }>()
    for (const w of workOrders) {
      const key = isoDate(w.contactDate)?.slice(0, 7) || ''
      const entry = monthly.get(key) || { created: 0, done: 0 }
      entry.created += 1
      if (w.statusId === 'done') entry.done += 1
      monthly.set(key, entry)
    }

    const byCategory = await prisma.workOrder.groupBy({ by: ['category'], _count: { _all: true } })
    const byTeam = ['TEK', 'KOM', 'INF', 'OPS', 'GEN'].map((id) => {
      const group = tasks.filter((t) => t.teamId === id)
      return { id, total: group.length, done: group.filter((t) => t.status === 'done').length, open: group.filter((t) => t.status !== 'done').length }
    })

    return {
      kpi: {
        activeProjects: projectRows.filter((r) => r.p.status === 'aktif').length,
        totalProjects: projects.length,
        workOrders: workOrders.length,
        workOrdersProgress: workOrders.filter((w) => w.statusId === 'progress').length,
        overdueProjects: projectRows.filter((r) => isOverdue(r.p.dueDate, r.p.status, ['selesai', 'batal'])).length,
        completedWorkOrders: workOrders.filter((w) => w.statusId === 'done').length,
        pendingApprovals: approvals.filter((a) => a.status === 'pending').length,
        activeCustomers: customers.filter((c) => c.status === 'Active').length,
        surveys: surveys.length,
        tasks: tasks.length,
        tasksDone: tasks.filter((t) => t.status === 'done').length,
      },
      statusCounts,
      categoryCounts: byCategory.sort((a, b) => b._count._all - a._count._all).map((c) => ({ category: c.category, count: c._count._all })),
      monthly: [...monthly.entries()].sort().map(([month, v]) => ({ month, ...v })),
      byTeam,
      recentWorkOrders: workOrders.slice(0, 8).map((w) => ({
        id: w.id,
        number: w.number,
        customerName: w.project.customer.name,
        category: w.category,
        serviceName: w.serviceName,
        statusId: w.statusId,
        statusName: w.status.name,
        statusColor: w.status.color,
        date: isoDate(w.contactDate),
        taskTotal: w.tasks.length,
        taskDone: w.tasks.filter((t) => t.status === 'done').length,
      })),
      pendingApprovalRows: approvals.filter((a) => a.status === 'pending').slice(0, 5).map((a) => ({
        id: a.id,
        title: a.title,
        requester: a.requester?.name || null,
        date: isoDate(a.date),
        ref: a.ref,
      })),
      activities: activities.map((a) => ({ id: a.id, detail: a.detail, action: a.action, user: a.user.name, project: a.project?.code || null, at: a.createdAt })),
      meta: params.get('meta') === '1' ? await loadMeta() : undefined,
      permissions: DEFAULT_PERMISSIONS[user.role as Role],
      scope: DATA_SCOPE[user.role as Role],
      role: user.role,
    }
  })
}
