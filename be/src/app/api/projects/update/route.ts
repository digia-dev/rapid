import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { parseInputDate } from '@/lib/format'
import { projectCreateSchema, zodErrors } from '@/lib/validators'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Project', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = projectCreateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data project belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    const customer = await prisma.customer.findUnique({ where: { id: input.customerId } })
    if (!customer) throw new HttpError(404, 'Pelanggan tidak ditemukan')
    const exists = await prisma.project.findFirst({ where: { customerId: customer.id, site: input.site } })
    if (exists) throw new HttpError(400, 'Project untuk pelanggan + site ini sudah ada', { site: 'Kombinasi pelanggan + site sudah dipakai' })
    const count = await prisma.project.count()
    const created = await prisma.project.create({
      data: {
        id: `P${String(count + 1).padStart(4, '0')}`,
        code: `PRJ-2026-${String(count + 1).padStart(3, '0')}`,
        name: input.name || `${customer.name} — ${input.site}`,
        customerId: customer.id,
        site: input.site,
        branchId: customer.branchId,
        managerId: input.managerId || user.id,
        status: 'draft',
        startDate: new Date(),
        dueDate: input.dueDate ? parseInputDate(input.dueDate) : null,
        description: input.description || `Kegiatan layanan untuk ${customer.name} pada site ${input.site}.`,
      },
    })
    await logActivity(user.id, created.id, 'PROJECT', `Membuat project ${created.code} — ${created.name}`)
    return { id: created.id, code: created.code }
  })
}
