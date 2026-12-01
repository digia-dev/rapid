import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate, parseInputDate } from '@/lib/format'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

const EVENT_TYPES = ['Site survey', 'Installation', 'Customer Meeting', 'Delivery Deadline', 'Document Deadline', 'Internal', 'Task']

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const from = params.get('from')
    const to = params.get('to')
    const projectId = params.get('projectId')
    const rows = await prisma.projectEvent.findMany({
      where: {
        ...(projectId ? { projectId } : {}),
        ...(from || to ? { date: { ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}) } } : {}),
      },
      include: { project: { select: { id: true, code: true, customer: { select: { name: true } } } } },
      orderBy: { date: 'asc' },
    })
    return {
      types: EVENT_TYPES,
      rows: rows.map((e) => ({
        id: e.id,
        title: e.title,
        type: e.type,
        date: isoDate(e.date),
        time: e.time,
        who: e.who,
        projectId: e.project?.id || null,
        projectCode: e.project?.code || '—',
        customer: e.project?.customer.name || '—',
      })),
    }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Project', 'create')
    const body = (await request.json().catch(() => ({}))) as { title?: string; type?: string; projectId?: string; date?: string; time?: string; who?: string }
    if (!body.title?.trim()) throw new HttpError(400, 'Judul event wajib diisi')
    const date = body.date ? parseInputDate(body.date) : null
    if (!date) throw new HttpError(400, 'Tanggal event wajib diisi')
    const count = await prisma.projectEvent.count()
    const created = await prisma.projectEvent.create({
      data: {
        id: `EVT-${String(count + 1).padStart(4, '0')}`,
        title: body.title.trim(),
        type: EVENT_TYPES.includes(body.type || '') ? body.type! : 'Internal',
        projectId: body.projectId || null,
        date,
        time: body.time || '09:00',
        who: body.who || user.name,
      },
    })
    if (body.projectId) await logActivity(user.id, body.projectId, 'EVENT', `Menambahkan jadwal: ${created.title}`)
    return { id: created.id }
  })
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Project', 'delete')
    const params = searchParams(request.url)
    const id = params.get('id')
    if (!id) throw new HttpError(400, 'ID event wajib diisi')
    const existing = await prisma.projectEvent.findUnique({ where: { id } })
    await prisma.projectEvent.delete({ where: { id } })
    if (existing?.projectId) await logActivity(user.id, existing.projectId, 'EVENT', `Menghapus jadwal: ${existing.title}`)
    return { ok: true }
  })
}
