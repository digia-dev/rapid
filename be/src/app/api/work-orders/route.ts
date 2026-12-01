import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { canMoveWorkOrder, nextStatuses, type Role } from '@/lib/permissions'
import { toWorkOrderRow, woInclude } from '@/lib/serializers/work-order'
import { resolveVendor, vendorMapByCode } from '@/lib/vendor'
import { STATUS_LABEL } from '@/lib/format'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const params = searchParams(request.url)
    const where: Record<string, unknown> = {}
    const status = params.get('status')
    const category = params.get('category')
    const customerId = params.get('customerId')
    const team = params.get('team')
    const from = params.get('from')
    const to = params.get('to')
    if (status) where.statusId = status
    if (category) where.category = category
    if (from || to) {
      where.contactDate = {
        ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
      }
    }
    if (customerId) where.project = { customer: { is: { OR: [{ customerId }, { id: customerId }] } } }
    if (team) where.tasks = { some: { teamId: team } }
    const q = (params.get('q') || '').trim().toLowerCase()
    if (q) {
      where.OR = [
        { number: { contains: q } },
        { serviceName: { contains: q } },
        { picName: { contains: q } },
        { project: { customer: { name: { contains: q } } } },
        { service: { sid: { contains: q } } },
      ]
    }

    const all = await prisma.workOrder.findMany({ where, include: woInclude, orderBy: [{ contactDate: 'desc' }, { number: 'desc' }] })
    const vendors = await vendorMapByCode()
    const role = user.role as Role
    const rows = all.map((wo) => {
      const row = toWorkOrderRow(wo, resolveVendor(wo, vendors))
      return {
        ...row,
        transitions: nextStatuses(row.statusId)
          .filter((s) => canMoveWorkOrder(role, row.statusId, s))
          .map((s) => ({ id: s, label: STATUS_LABEL[s] })),
      }
    })
    const summary = {
      total: rows.length,
      done: rows.filter((r) => r.statusId === 'done').length,
      progress: rows.filter((r) => r.statusId === 'progress').length,
      approval: rows.filter((r) => r.statusId === 'menunggu_approval').length,
      withTasks: rows.filter((r) => r.taskTotal > 0).length,
    }
    const size = Math.max(1, Math.min(100, Number(params.get('size') || 15)))
    const page = Number(params.get('page') || 1)
    const totalPages = Math.max(1, Math.ceil(rows.length / size))
    const current = Math.min(Math.max(1, page), totalPages)
    const paged = rows.slice((current - 1) * size, current * size)
    void HttpError
    return { rows: paged, total: rows.length, page: current, pages: totalPages, size, summary }
  })
}
