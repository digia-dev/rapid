import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

/**
 * Gabungkan pelanggan duplikat ke satu pelanggan utama berdasarkan CID.
 * Semua data anak (project, layanan, activity) dipindahkan lalu pelanggan duplikat dihapus.
 * Bila CID antar-pelanggan berbeda, perintah ditolak — penggabungan hanya untuk CID yang sama.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Customers', 'update')
    const body = (await request.json().catch(() => ({}))) as { keepId?: string; mergeIds?: string[] }
    const keepId = body.keepId
    const mergeIds = (body.mergeIds || []).filter((id) => id && id !== keepId)
    if (!keepId) throw new HttpError(400, 'Pelanggan utama wajib dipilih')
    if (!mergeIds.length) throw new HttpError(400, 'Pilih minimal satu pelanggan duplikat')

    const keep = await prisma.customer.findUnique({ where: { id: keepId } })
    if (!keep) throw new HttpError(404, 'Pelanggan utama tidak ditemukan')
    const merge = await prisma.customer.findMany({ where: { id: { in: mergeIds } } })
    if (merge.length !== mergeIds.length) throw new HttpError(404, 'Sebagian pelanggan duplikat tidak ditemukan')

    const otherCid = merge.find((c) => c.customerId !== keep.customerId)
    if (otherCid) {
      throw new HttpError(400, `CID berbeda (${otherCid.customerId} vs ${keep.customerId}). Gabungkan hanya pelanggan dengan CID sama.`)
    }

    const moved = { projects: 0, services: 0, activities: 0 }
    for (const dup of merge) {
      // Site yang sama di kedua pelanggan digabung ke satu project.
      const keepProjects = await prisma.project.findMany({ where: { customerId: keep.id } })
      const dupProjects = await prisma.project.findMany({ where: { customerId: dup.id } })
      const movedProjectIds: string[] = []
      for (const dp of dupProjects) {
        const same = keepProjects.find((p) => p.site === dp.site)
        if (same) {
          await prisma.projectService.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.workOrder.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.task.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.survey.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.document.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.activity.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.approval.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.asset.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.ticket.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.projectEvent.updateMany({ where: { projectId: dp.id }, data: { projectId: same.id } })
          await prisma.project.delete({ where: { id: dp.id } })
        } else {
          await prisma.project.update({ where: { id: dp.id }, data: { customerId: keep.id } })
          movedProjectIds.push(dp.id)
        }
        moved.projects += 1
      }
      const svc = await prisma.projectService.updateMany({ where: { customerId: dup.id }, data: { customerId: keep.id } })
      const act = await prisma.activity.count({ where: { projectId: { in: movedProjectIds } } })
      moved.services += svc.count
      moved.activities += act
      await prisma.customer.delete({ where: { id: dup.id } })
    }

    const enriched = await prisma.customer.update({
      where: { id: keep.id },
      data: {
        alias: keep.alias ?? merge.find((c) => c.alias)?.alias ?? null,
        industry: keep.industry ?? merge.find((c) => c.industry)?.industry ?? null,
        npwp: keep.npwp ?? merge.find((c) => c.npwp)?.npwp ?? null,
        picName: keep.picName ?? merge.find((c) => c.picName)?.picName ?? null,
        picPhone: keep.picPhone ?? merge.find((c) => c.picPhone)?.picPhone ?? null,
        note: keep.note ?? merge.find((c) => c.note)?.note ?? null,
      },
    })

    await logActivity(user.id, null, 'CUSTOMER', `Menggabungkan ${merge.length} pelanggan duplikat CID ${keep.customerId} ke ${keep.name}`)
    return { id: enriched.id, customerId: enriched.customerId, merged: merge.length, moved }
  })
}
