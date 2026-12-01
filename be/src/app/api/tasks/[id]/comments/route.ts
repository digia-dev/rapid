import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

/** Komentar pada task (mendukung mention @nama di teks). */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    let id = ''
    try {
      id = (await context.params).id
    } catch {
      const parts = new URL(request.url).pathname.split('/').filter(Boolean)
      id = parts[parts.indexOf('tasks') + 1] || ''
    }
    const task = await prisma.task.findUnique({ where: { id } })
    if (!task) throw new HttpError(404, 'Task tidak ditemukan')
    const body = (await request.json().catch(() => ({}))) as { comment?: string }
    if (!body.comment?.trim()) throw new HttpError(400, 'Komentar wajib diisi')
    const created = await prisma.comment.create({ data: { id: `CM${Date.now().toString(36)}`, taskId: id, authorId: user.id, body: body.comment.trim() } })
    await logActivity(user.id, task.projectId, 'TASK', `Mengomentari task ${task.title}`)
    return { id: created.id }
  })
}
