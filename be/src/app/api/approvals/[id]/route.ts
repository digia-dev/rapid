import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { approvalDecisionSchema, zodErrors } from '@/lib/validators'
import { isoDate } from '@/lib/format'
import { createNotification } from '@/lib/notify'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Work Order', 'approve')
    const { id } = await params
    const body = await request.json().catch(() => ({}))
    const parsed = approvalDecisionSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Keputusan approval tidak valid', zodErrors(parsed.error))
    const approval = await prisma.approval.findUnique({ where: { id }, include: { steps: { orderBy: { id: 'asc' } }, workOrder: true } })
    if (!approval) throw new HttpError(404, 'Approval tidak ditemukan')
    if (approval.status !== 'pending') throw new HttpError(400, 'Approval ini sudah diputuskan')
    const current = approval.steps.find((s) => s.status === 'pending')
    if (!current) throw new HttpError(400, 'Tidak ada tahap yang menunggu keputusan')
    const approve = parsed.data.decision === 'approve'
    await prisma.approvalStep.update({
      where: { id: current.id },
      data: { status: approve ? 'approved' : 'rejected', deciderId: user.id, decidedAt: new Date() },
    })
    const remaining = approval.steps.filter((s) => s.id !== current.id && s.status === 'pending')
    const final = approve && remaining.length === 0
    await prisma.approval.update({
      where: { id },
      data: {
        status: approve ? (final ? 'approved' : 'pending') : 'rejected',
        reason: approve ? approval.reason : parsed.data.comment || null,
      },
    })
    if (final && approval.workOrderId) {
      // Trial / dismantle etc. can only progress once fully approved: unlocked for execution but still PROGRESS.
      await prisma.workOrder.update({ where: { id: approval.workOrderId }, data: { statusId: 'progress' } })
    }
    if (!approve && approval.workOrderId) {
      await prisma.workOrder.update({ where: { id: approval.workOrderId }, data: { statusId: 'revisi' } })
    }
    await logActivity(user.id, approval.projectId, 'APPROVAL', `${approve ? 'Menyetujui' : 'Menolak'} ${approval.title}${parsed.data.comment ? `: ${parsed.data.comment}` : ''}`)

    // Notifikasi keputusan ke pemohon + stakeholder WO.
    const outcome = approve ? (final ? 'disetujui' : 'disetujui (menunggu tahap berikutnya)') : 'ditolak'
    await createNotification({
      kind: 'approval-decided',
      title: `${approval.title} ${outcome}`,
      body: `${current.name} diputuskan oleh ${user.name}${parsed.data.comment ? ` — ${parsed.data.comment}` : ''}.`,
      userId: approval.requesterId,
      refType: 'approval',
      refId: approval.id,
    })
    if (approval.workOrderId) {
      const wo = await prisma.workOrder.findUnique({ where: { id: approval.workOrderId }, select: { number: true, creatorId: true } })
      if (wo?.creatorId && wo.creatorId !== approval.requesterId) {
        await createNotification({
          kind: 'approval-decided',
          title: `Approval ${wo.number} ${outcome}`,
          body: `${approval.title} — diputuskan oleh ${user.name}.`,
          userId: wo.creatorId,
          refType: 'work_order',
          refId: approval.workOrderId,
        })
      }
    }

    return { ok: true, step: current.name, status: approve ? (final ? 'approved' : 'partial') : 'rejected', at: isoDate(new Date()) }
  })
}
