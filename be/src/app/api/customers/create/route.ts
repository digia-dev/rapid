import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { customerSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Customers', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = customerSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data pelanggan belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    const count = await prisma.customer.count()

    // CID adalah kunci pelanggan: satu CID = satu pelanggan. Bila CID sudah ada,
    // data pelanggan itu dilengkapi (bukan dibuat ganda); project dipisah per site.
    if (input.customerId) {
      const existing = await prisma.customer.findUnique({ where: { customerId: input.customerId } })
      if (existing) {
        const merged = await prisma.customer.update({
          where: { id: existing.id },
          data: {
            alias: existing.alias || input.alias || null,
            site: existing.site || input.site || null,
            branchId: existing.branchId || input.branchId || '3174',
            industry: existing.industry || input.industry || null,
            npwp: existing.npwp || input.npwp || null,
            picName: existing.picName || input.picName || null,
            picPhone: existing.picPhone || input.picPhone || null,
            note: input.note || existing.note || null,
          },
        })
        await logActivity(user.id, null, 'CUSTOMER', `Pelanggan CID ${merged.customerId} sudah terdaftar — data dilengkapi`)
        return { id: merged.id, customerId: merged.customerId, merged: true }
      }
    }

    const customerId = input.customerId || `LOCAL-${String(new Date().getFullYear()).slice(2)}${String(count + 1).padStart(4, '0')}`
    const created = await prisma.customer.create({
      data: { id: `C${String(count + 1).padStart(3, '0')}${Date.now().toString(36).slice(-2)}`, customerId, name: input.name, alias: input.alias || null, site: input.site || null, status: input.status || 'Active', branchId: input.branchId || '3174', industry: input.industry || null, note: input.note || null, npwp: input.npwp || null, picName: input.picName || null, picPhone: input.picPhone || null },
    })
    await logActivity(user.id, null, 'CUSTOMER', `Menambahkan pelanggan ${created.customerId} — ${created.name}`)
    void searchParams(request.url)
    return { id: created.id, customerId: created.customerId, merged: false }
  })
}
