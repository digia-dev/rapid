import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate, titleCase } from '@/lib/format'
import { loadMeta } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const where: Record<string, unknown> = {}
    if (params.get('status')) where.status = params.get('status')
    if (params.get('category')) where.category = params.get('category')
    const assets = await prisma.asset.findMany({
      where,
      include: {
        branch: { select: { city: true } },
        workOrder: { select: { number: true, project: { select: { code: true, customer: { select: { name: true } } } } } },
        assignments: { include: { user: { select: { name: true } } }, orderBy: { date: 'desc' }, take: 1 },
      },
      orderBy: { code: 'asc' },
    })
    const rows = assets.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      category: a.category,
      brand: a.brand,
      model: a.model,
      serial: a.serial,
      branch: a.branch?.city || null,
      location: a.location,
      condition: a.condition,
      status: a.status,
      value: a.value,
      workOrderNumber: a.workOrder?.number || null,
      projectCode: a.workOrder?.project.code || null,
      customerName: a.workOrder?.project.customer.name || null,
      holder: a.assignments[0]?.user?.name || null,
      acquiredAt: isoDate(a.acquiredAt),
      statusLabel: titleCase(a.status),
    }))
    return {
      rows,
      summary: {
        total: rows.length,
        available: rows.filter((r) => r.status === 'available').length,
        assigned: rows.filter((r) => r.status === 'assigned').length,
        maintenance: rows.filter((r) => r.status === 'maintenance').length,
        totalValue: rows.reduce((n, r) => n + (r.value || 0), 0),
      },
      meta: await loadMeta(),
    }
  })
}
