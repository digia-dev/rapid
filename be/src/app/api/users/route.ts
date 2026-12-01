import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { userCreateSchema, userUpdateSchema, zodErrors } from '@/lib/validators'
import bcrypt from 'bcryptjs'
import { isoDate } from '@/lib/format'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const users = await prisma.user.findMany({ include: { branch: { select: { city: true, name: true } } }, orderBy: [{ role: 'asc' }, { name: 'asc' }] })
    const counts = await prisma.task.groupBy({ by: ['assigneeId'], _count: { _all: true } })
    const open = await prisma.task.groupBy({ by: ['assigneeId'], _count: { _all: true }, where: { status: { in: ['todo', 'progress', 'blocked', 'in_review'] } } })
    return {
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        active: u.active,
        branch: u.branch?.city || u.branch?.name || null,
        branchId: u.branchId,
        phone: u.phone,
        openTasks: open.find((c) => c.assigneeId === u.id)?._count._all || 0,
        totalTasks: counts.find((c) => c.assigneeId === u.id)?._count._all || 0,
        createdAt: isoDate(u.createdAt),
      })),
      summary: Object.fromEntries(['Admin', 'Director', 'Manager', 'Staff'].map((r) => [r, users.filter((u) => u.role === r).length])),
    }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = userCreateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data pengguna belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    const dup = await prisma.user.findUnique({ where: { email: input.email } })
    if (dup) throw new HttpError(400, 'Email sudah terdaftar', { email: 'Email sudah terdaftar' })
    const created = await prisma.user.create({
      data: {
        id: `u${Date.now().toString(36)}`,
        name: input.name,
        email: input.email,
        password: await bcrypt.hash(input.password || process.env.DEFAULT_PASSWORD || 'rapid123', 10),
        role: input.role,
        branchId: input.branchId || '3174',
        phone: input.phone || null,
        active: true,
      },
    })
    await logActivity(user.id, null, 'USER', `Menambahkan pengguna ${created.email} (${created.role})`)
    return { id: created.id }
  })
}

export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'update')
    const body = (await request.json().catch(() => ({}))) as { id?: string } & Record<string, unknown>
    if (!body.id) throw new HttpError(400, 'ID pengguna wajib diisi')
    const parsed = userUpdateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data pengguna tidak valid', zodErrors(parsed.error))
    const target = await prisma.user.findUnique({ where: { id: body.id } })
    if (!target) throw new HttpError(404, 'Pengguna tidak ditemukan')
    const input = parsed.data
    if (target.id === user.id && input.active === false) throw new HttpError(400, 'Tidak dapat menonaktifkan akun sendiri')
    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        name: input.name ?? undefined,
        email: input.email ?? undefined,
        role: input.role ?? undefined,
        branchId: input.branchId ?? undefined,
        phone: input.phone ?? undefined,
        active: input.active ?? undefined,
        password: input.password ? await bcrypt.hash(input.password, 10) : undefined,
      },
    })
    await logActivity(user.id, null, 'USER', `Memperbarui pengguna ${updated.email}`)
    return { ok: true }
  })
}
