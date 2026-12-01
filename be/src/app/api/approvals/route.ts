import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate, titleCase } from '@/lib/format'
import { loadMeta, paginate } from '@/lib/queries'
import { createNotification } from '@/lib/notify'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const where: Record<string, unknown> = {}
    if (params.get('status')) where.status = params.get('status')
    if (params.get('kind')) where.kind = params.get('kind')
    const rows = await prisma.approval.findMany({
      where,
      include: {
        steps: { include: { decider: { select: { name: true } } }, orderBy: { id: 'asc' } },
        requester: { select: { id: true, name: true, role: true } },
        workOrder: { select: { number: true, category: true, project: { select: { code: true, customer: { select: { name: true } } } } } },
      },
      orderBy: [{ status: 'asc' }, { date: 'desc' }],
    })
    const mapped = rows.map((a) => ({
      id: a.id,
      kind: a.kind,
      kindLabel: a.kind === 'wo' ? 'Work Order' : titleCase(a.kind),
      ref: a.ref,
      title: a.title,
      status: a.status,
      reason: a.reason,
      date: isoDate(a.date),
      requester: a.requester,
      category: a.workOrder?.category || null,
      projectCode: a.workOrder?.project.code || null,
      customerName: a.workOrder?.project.customer.name || null,
      workOrderId: a.workOrderId,
      steps: a.steps.map((s) => ({ name: s.name, status: s.status, decider: s.decider?.name || null, decidedAt: isoDate(s.decidedAt) })),
    }))
    const result = paginate(mapped, Number(params.get('page') || 1), Number(params.get('size') || 10))
    return {
      ...result,
      summary: {
        pending: mapped.filter((m) => m.status === 'pending').length,
        approved: mapped.filter((m) => m.status === 'approved').length,
        rejected: mapped.filter((m) => m.status === 'rejected').length,
      },
      meta: params.get('meta') === '1' ? await loadMeta() : undefined,
    }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const body = (await request.json().catch(() => ({}))) as { type?: string; workOrderIds?: string[] }
    if (body.type !== 'bulk') throw new HttpError(400, 'Permintaan tidak valid')
    const ids = body.workOrderIds || []
    const workOrders = await prisma.workOrder.findMany({ where: { id: { in: ids }, category: { in: ['TRIAL', 'BOD', 'DISMANTLE', 'ISOLIR'] } }, include: { status: true } })
    const missing = ids.filter((id) => !workOrders.some((w) => w.id === id))
    if (missing.length) throw new HttpError(400, 'Sebagian work order tidak memerlukan approval atau tidak ditemukan')
    const created: string[] = []
    for (const wo of workOrders) {
      const exists = await prisma.approval.findFirst({ where: { ref: wo.number, status: { in: ['pending', 'approved'] } } })
      if (exists) continue
      const count = await prisma.approval.count()
      const apv = await prisma.approval.create({
        data: {
          id: `APV-${String(count + 1).padStart(3, '0')}`,
          kind: 'wo',
          ref: wo.number,
          title: `Persetujuan ${titleCase(wo.category)} — ${wo.number}`,
          projectId: wo.projectId,
          workOrderId: wo.id,
          requesterId: user.id,
          status: 'pending',
          steps: { create: [{ id: `APS${Date.now().toString(36)}1`, name: 'Verifikasi Manager' }, { id: `APS${Date.now().toString(36)}2`, name: 'Persetujuan Director' }] },
        },
      })
      created.push(apv.id)
      // Notifikasi approval-requested (item 15) — broadcast ke approver (userId null).
      await createNotification({
        kind: 'approval-requested',
        title: `Approval diminta: ${wo.number}`,
        body: `${user.name} mengajukan persetujuan ${titleCase(wo.category)} untuk ${wo.number}.`,
        refType: 'approval',
        refId: apv.id,
      })
    }
    return { created: created.length, ids: created }
  })
}
