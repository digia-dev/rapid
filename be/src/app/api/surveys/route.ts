import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate } from '@/lib/format'
import { loadMeta, paginate } from '@/lib/queries'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const where: Record<string, unknown> = {}
    if (params.get('status')) where.status = params.get('status')
    const rows = await prisma.survey.findMany({
      where,
      include: {
        workOrder: { select: { id: true, number: true } },
        project: { select: { id: true, code: true, site: true, customer: { select: { name: true } } } },
        surveyor: { select: { id: true, name: true } },
      },
      orderBy: { date: 'desc' },
    })
    const mapped = rows.map((s) => ({
      id: s.id,
      number: s.number,
      date: isoDate(s.date),
      status: s.status,
      projectId: s.project.id,
      projectCode: s.project.code,
      site: s.project.site,
      customerName: s.project.customer.name,
      workOrderId: s.workOrder?.id || null,
      workOrderNumber: s.workOrder?.number || null,
      surveyor: s.surveyor,
      observations: s.observations,
      distance: s.distance,
      core: s.core,
      rx: s.rx,
      los: s.los,
      recommendation: s.recommendation,
      constraint: s.constraint,
      note: s.note,
    }))
    const page = paginate(mapped, Number(params.get('page') || 1), Number(params.get('size') || 15))
    return {
      ...page,
      summary: {
        total: mapped.length,
        approved: mapped.filter((m) => m.status === 'approved').length,
        submitted: mapped.filter((m) => m.status === 'submitted').length,
        draft: mapped.filter((m) => m.status === 'draft').length,
        rejected: mapped.filter((m) => m.status === 'rejected').length,
      },
      meta: await loadMeta(),
    }
  })
}
