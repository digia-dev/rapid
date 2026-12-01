import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { parseInputDate } from '@/lib/format'
import { taskCreateSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Task', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = taskCreateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data task belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    const wo = await prisma.workOrder.findUnique({ where: { id: input.workOrderId } })
    if (!wo) throw new HttpError(404, 'Work order tidak ditemukan')
    const team = await prisma.team.findUnique({ where: { id: input.teamId } })
    if (!team) throw new HttpError(404, 'Divisi tidak ditemukan')
    const created = await prisma.task.create({
      data: {
        id: `T${Date.now().toString(36)}`,
        workOrderId: wo.id,
        projectId: wo.projectId,
        teamId: team.id,
        title: input.title,
        description: input.description || null,
        assigneeId: input.assigneeId || null,
        creatorId: user.id,
        status: 'todo',
        priority: input.priority,
        contactDate: new Date(),
        dueDate: input.dueDate ? parseInputDate(input.dueDate) : new Date(Date.now() + 3 * 86400000),
      },
    })
    await logActivity(user.id, wo.projectId, 'TASK', `Menambahkan task ${team.name}: ${created.title} (${wo.number})`)
    return { id: created.id }
  })
}
