import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import type { Role } from '@/lib/permissions'
import { can } from '@/lib/permissions'

export const dynamic = 'force-dynamic'

/** Approve / return a survey (Manager and Director only). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    const { id } = await params
    const body = (await request.json().catch(() => ({}))) as { action?: string; note?: string }
    const survey = await prisma.survey.findUnique({ where: { id } })
    if (!survey) throw new HttpError(404, 'Survey tidak ditemukan')
    const action = body.action
    if (action === 'approve') {
      assertCan(user, 'Survey', 'approve')
      if (!can(user.role as Role, 'Survey', 'approve')) throw new HttpError(403, 'Hanya Manager/Director yang dapat menyetujui survey')
      await prisma.survey.update({ where: { id }, data: { status: 'approved' } })
      await logActivity(user.id, survey.projectId, 'SURVEY', `Menyetujui survey ${survey.number}`)
    } else if (action === 'return') {
      assertCan(user, 'Survey', 'approve')
      if (!body.note?.trim()) throw new HttpError(400, 'Catatan pengembalian wajib diisi', { note: 'Catatan wajib diisi' })
      await prisma.survey.update({ where: { id }, data: { status: 'rejected', note: body.note.trim() } })
      await logActivity(user.id, survey.projectId, 'SURVEY', `Mengembalikan survey ${survey.number}: ${body.note.trim()}`)
    } else if (action === 'submit') {
      assertCan(user, 'Survey', 'submit')
      await prisma.survey.update({ where: { id }, data: { status: 'submitted' } })
      await logActivity(user.id, survey.projectId, 'SURVEY', `Mengajukan survey ${survey.number} untuk review`)
    } else {
      throw new HttpError(400, 'Aksi tidak dikenal')
    }
    return { ok: true }
  })
}
