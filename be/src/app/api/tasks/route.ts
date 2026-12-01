import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { handle, requireUser, searchParams } from '@/lib/api'
import { loadMeta, paginate } from '@/lib/queries'
import { syncOverdueNotifications } from '@/lib/notify'
import { taskInclude, toTaskRow } from '@/lib/serializers/task'

export const dynamic = 'force-dynamic'

/** Daftar task: filter per project/WO/divisi/status/PIC + cari. `id` untuk satu task (dipakai drawer). */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const params = searchParams(request.url)
    const where: Prisma.TaskWhereInput = {}
    const team = params.get('team')
    const status = params.get('status')
    const assignee = params.get('assignee')
    const workOrderId = params.get('workOrderId')
    const projectId = params.get('projectId')
    const id = params.get('id')
    if (id) where.id = id
    if (team) where.teamId = team
    if (status) where.status = status
    if (assignee) where.assigneeId = assignee
    if (workOrderId) where.workOrderId = workOrderId
    if (projectId) where.projectId = projectId
    if (params.get('mine') === '1') where.assigneeId = user.id
    if (params.get('overdue') === '1') {
      where.dueDate = { lt: new Date(new Date().toISOString().slice(0, 10)) }
      where.status = { notIn: ['done', 'cancelled'] }
    }
    const q = (params.get('q') || '').trim().toLowerCase()
    if (q) where.OR = [{ title: { contains: q } }, { number: { contains: q } }, { description: { contains: q } }]
    // Task overdue → notifikasi personal saat daftar dibaca (tanpa cron). Hanya untuk daftar milik sendiri.
    if (params.get('mine') === '1' || params.get('overdue') === '1') await syncOverdueNotifications(user.id)

    const rows = await prisma.task.findMany({ where, include: taskInclude, orderBy: [{ contactDate: 'desc' }, { createdAt: 'asc' }] })
    const mapped = rows.map(toTaskRow)
    const summary = {
      total: mapped.length,
      done: mapped.filter((r) => r.status === 'done').length,
      progress: mapped.filter((r) => r.status === 'progress').length,
      todo: mapped.filter((r) => r.status === 'todo').length,
      blocked: mapped.filter((r) => r.status === 'blocked').length,
      overdue: mapped.filter((r) => r.overdue).length,
    }
    const pageSize = Number(params.get('size') || 0)
    const page = pageSize ? paginate(mapped, Number(params.get('page') || 1), pageSize) : { rows: mapped, total: mapped.length, page: 1, pages: 1, size: mapped.length }
    return {
      ...page,
      summary,
      byDivision: ['TEK', 'KOM', 'INF', 'OPS', 'GEN'].map((teamId) => ({
        id: teamId,
        total: mapped.filter((r) => r.teamId === teamId).length,
        done: mapped.filter((r) => r.teamId === teamId && r.status === 'done').length,
        progress: mapped.filter((r) => r.teamId === teamId && r.status === 'progress').length,
        todo: mapped.filter((r) => r.teamId === teamId && r.status === 'todo').length,
      })),
      meta: params.get('meta') === '1' ? await loadMeta() : undefined,
    }
  })
}
