import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { isoDate, TASK_STATUS_LABEL } from '@/lib/format'
import { stripTeamTag } from '@/lib/serializers/task'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

function readTaskId(request: Request): string {
  const parts = new URL(request.url).pathname.split('/').filter(Boolean)
  const at = parts.indexOf('tasks')
  return at >= 0 ? parts[at + 1] || '' : ''
}

/** Detail lengkap task untuk modal: atribut, checklist, subtask, komentar, lampiran, riwayat. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const id = readTaskId(request)
    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        team: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
        creator: { select: { name: true } },
        workOrder: { select: { id: true, number: true, category: true, project: { select: { id: true, code: true, customer: { select: { name: true } } } } } },
        checklist: { orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] },
        subtasks: { include: { assignee: { select: { name: true } }, team: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
        comments: { include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
        attachments: { orderBy: { createdAt: 'desc' } },
      },
    })
    if (!task) throw new HttpError(404, 'Task tidak ditemukan')

    const activities = await prisma.activity.findMany({
      where: { projectId: task.projectId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    })

    return {
      id: task.id,
      number: task.number,
      title: stripTeamTag(task.title),
      description: task.description,
      status: task.status,
      statusLabel: TASK_STATUS_LABEL[task.status] || task.status,
      priority: task.priority,
      teamId: task.teamId,
      teamName: task.team.name,
      assignee: task.assignee,
      creator: task.creator?.name || null,
      start: isoDate(task.contactDate),
      due: isoDate(task.dueDate),
      evidence: task.evidence,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
      workOrder: { id: task.workOrder.id, number: task.workOrder.number, category: task.workOrder.category },
      project: { id: task.workOrder.project.id, code: task.workOrder.project.code, customer: task.workOrder.project.customer.name },
      checklist: task.checklist.map((c) => ({ id: c.id, text: c.text, done: c.done })),
      subtasks: task.subtasks.map((s) => ({ id: s.id, title: stripTeamTag(s.title), status: s.status, statusLabel: TASK_STATUS_LABEL[s.status] || s.status, teamId: s.teamId, teamName: s.team.name, assignee: s.assignee?.name || null })),
      comments: task.comments.map((c) => ({ id: c.id, body: c.body, author: c.author.name, authorId: c.author.id, at: c.createdAt.toISOString() })),
      attachments: task.attachments.map((a) => ({ id: a.id, name: a.name, url: a.url, kind: /^data:image\//.test(a.url || '') ? 'image' : 'file', at: a.createdAt.toISOString() })),
      history: activities.map((a) => ({ id: a.id, user: a.user.name, detail: a.detail, at: a.createdAt.toISOString() })),
    }
  })
}

/** Ubah atribut, checklist, atau evidence task. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Task', 'update')
    const id = readTaskId(request)
    const task = await prisma.task.findUnique({ where: { id } })
    if (!task) throw new HttpError(404, 'Task tidak ditemukan')
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

    // checklist
    if (body.checklistAction) {
      if (body.checklistAction === 'add' && typeof body.text === 'string' && body.text.trim()) {
        const count = await prisma.checklistItem.count({ where: { taskId: id } })
        await prisma.checklistItem.create({ data: { id: `CL${Date.now().toString(36)}`, taskId: id, text: body.text.trim(), sort: count } })
      } else if (body.checklistAction === 'toggle' && typeof body.itemId === 'string') {
        const item = await prisma.checklistItem.findUnique({ where: { id: body.itemId } })
        if (item) await prisma.checklistItem.update({ where: { id: body.itemId }, data: { done: !item.done } })
      } else if (body.checklistAction === 'delete' && typeof body.itemId === 'string') {
        await prisma.checklistItem.delete({ where: { id: body.itemId } })
      }
      await logActivity(user.id, task.projectId, 'TASK', `Memperbarui checklist task ${task.title}`)
      return { ok: true }
    }

    // lampiran: foto/bukti disimpan sebagai data URL (batas ukuran dijaga di klien & server)
    if (body.attach && typeof body.attach === 'string') {
      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'lampiran'
      const isDataUrl = body.attach.startsWith('data:')
      const maxBytes = 3 * 1024 * 1024
      if (isDataUrl && body.attach.length > maxBytes * 1.4) throw new HttpError(413, 'Ukuran gambar terlalu besar (maks ±3 MB)')
      await prisma.attachment.create({
        data: { id: `AT${Date.now().toString(36)}`, taskId: id, name, url: isDataUrl ? body.attach : null },
      })
      await logActivity(user.id, task.projectId, 'TASK', `Menambahkan ${isDataUrl ? 'foto bukti' : 'lampiran'} pada task ${task.title}`)
      return { ok: true }
    }

    const data: Record<string, unknown> = {}
    for (const field of ['title', 'description', 'status', 'priority', 'teamId', 'assigneeId', 'evidence'] as const) {
      if (typeof body[field] === 'string' || body[field] === null) data[field] = body[field]
    }
    if (typeof body.dueDate === 'string' && body.dueDate) data.dueDate = new Date(`${body.dueDate}T00:00:00Z`)
    if (typeof body.teamId === 'string' && body.teamId) data.teamId = body.teamId
    const updated = await prisma.task.update({ where: { id }, data })
    await logActivity(user.id, task.projectId, 'TASK', `Memperbarui task ${updated.title}${body.status ? ` → ${TASK_STATUS_LABEL[String(body.status)] || body.status}` : ''}`)
    return { ok: true }
  })
}

