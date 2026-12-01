import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { STATUS_LABEL } from '@/lib/format'
import { canMoveWorkOrder, nextStatuses } from '@/lib/permissions'
import { workOrderStatusSchema, zodErrors } from '@/lib/validators'
import type { Role } from '@/lib/permissions'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    const { id } = await params
    const body = await request.json().catch(() => ({}))
    const parsed = workOrderStatusSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Status tidak valid', zodErrors(parsed.error))
    const wo = await prisma.workOrder.findUnique({ where: { id } })
    if (!wo) throw new HttpError(404, 'Work order tidak ditemukan')
    const { statusId, reason } = parsed.data
    if (statusId === wo.statusId) return { ok: true }
    if (!canMoveWorkOrder(user.role as Role, wo.statusId, statusId)) {
      throw new HttpError(400, `Perubahan status ${STATUS_LABEL[wo.statusId]} → ${STATUS_LABEL[statusId] || statusId} tidak diizinkan`, {
        allowed: nextStatuses(wo.statusId).map((s) => STATUS_LABEL[s]).join(', ') || 'tidak ada (status final)',
      })
    }
    if (statusId !== 'done') assertCan(user, 'Work Order', 'update')
    await prisma.workOrder.update({ where: { id }, data: { statusId } })
    if (reason) {
      await prisma.comment.create({
        data: { id: `C${Date.now().toString(36)}`, workOrderId: id, authorId: user.id, body: `Perubahan status ke ${STATUS_LABEL[statusId]}: ${reason}` },
      })
    }
    await logActivity(user.id, wo.projectId, 'STATUS', `Work order ${wo.number}: ${STATUS_LABEL[wo.statusId]} → ${STATUS_LABEL[statusId] || statusId}`)
    // Progress of the project = share of closed work orders
    const [total, done] = await Promise.all([
      prisma.workOrder.count({ where: { projectId: wo.projectId } }),
      prisma.workOrder.count({ where: { projectId: wo.projectId, statusId: 'done' } }),
    ])
    await prisma.project.update({
      where: { id: wo.projectId },
      data: {
        progress: total ? Math.round((done / total) * 100) : 0,
        status: total && done === total ? 'selesai' : 'aktif',
        completedAt: total && done === total ? new Date() : null,
      },
    })
    return { ok: true, statusId, statusName: STATUS_LABEL[statusId] }
  })
}
