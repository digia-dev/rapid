import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { parseInputDate } from '@/lib/format'
import { taskUpdateSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Task', 'update')
    const { id } = await params
    const body = await request.json().catch(() => ({}))
    const parsed = taskUpdateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data task tidak valid', zodErrors(parsed.error))
    const task = await prisma.task.findUnique({ where: { id } })
    if (!task) throw new HttpError(404, 'Task tidak ditemukan')
    const input = parsed.data
    const updated = await prisma.task.update({
      where: { id },
      data: {
        title: input.title ?? undefined,
        description: input.description ?? undefined,
        assigneeId: input.assigneeId === undefined ? undefined : input.assigneeId,
        teamId: input.teamId ?? undefined,
        priority: input.priority ?? undefined,
        status: input.status ?? undefined,
        dueDate: input.dueDate === undefined ? undefined : input.dueDate ? parseInputDate(input.dueDate) : null,
        evidence: input.evidence ?? undefined,
      },
    })
    const changes: string[] = []
    if (input.status && input.status !== task.status) changes.push(`status ${task.status} → ${input.status}`)
    if (input.assigneeId && input.assigneeId !== task.assigneeId) {
      const next = await prisma.user.findUnique({ where: { id: input.assigneeId } })
      changes.push(`PIC → ${next?.name || input.assigneeId}`)
    }
    if (input.dueDate && input.dueDate !== task.dueDate?.toISOString().slice(0, 10)) changes.push(`tenggat → ${input.dueDate}`)
    await logActivity(user.id, task.projectId, 'TASK', `Memperbarui task ${updated.title}${changes.length ? ` (${changes.join(', ')})` : ''}`)
    return { ok: true, id: updated.id }
  })
}
