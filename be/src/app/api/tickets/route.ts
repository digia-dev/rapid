import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate } from '@/lib/format'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

/** Ticket / issue project (index.html: tab Ticket). */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const rows = await prisma.ticket.findMany({
      where: params.get('projectId') ? { projectId: params.get('projectId')! } : {},
      include: { project: { select: { id: true, code: true, customer: { select: { name: true } } } }, reporter: { select: { name: true } } },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    })
    return {
      rows: rows.map((t) => ({
        id: t.id,
        title: t.title,
        severity: t.severity,
        status: t.status,
        projectCode: t.project?.code || '—',
        projectId: t.project?.id || null,
        customer: t.project?.customer.name || '—',
        reporter: t.reporter?.name || '—',
        date: isoDate(t.createdAt),
      })),
    }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Project', 'create')
    const body = (await request.json().catch(() => ({}))) as { title?: string; projectId?: string; severity?: string }
    if (!body.title?.trim()) throw new HttpError(400, 'Judul ticket wajib diisi')
    const count = await prisma.ticket.count()
    const created = await prisma.ticket.create({
      data: {
        id: `TCK-${String(count + 1).padStart(4, '0')}`,
        title: body.title.trim(),
        projectId: body.projectId || null,
        severity: body.severity || 'Medium',
        status: 'open',
        reporterId: user.id,
      },
    })
    if (body.projectId) await logActivity(user.id, body.projectId, 'TICKET', `Membuat ticket: ${created.title}`)
    return { id: created.id }
  })
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Project', 'update')
    const body = (await request.json().catch(() => ({}))) as { id?: string; status?: string }
    if (!body.id || !body.status) throw new HttpError(400, 'ID dan status wajib diisi')
    if (!['open', 'progress', 'closed'].includes(body.status)) throw new HttpError(400, 'Status ticket tidak valid')
    const updated = await prisma.ticket.update({ where: { id: body.id }, data: { status: body.status } })
    if (updated.projectId) await logActivity(user.id, updated.projectId, 'TICKET', `Ticket ${updated.title} → ${body.status}`)
    return { ok: true }
  })
}
