import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { serviceUpdateSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

type ServiceRow = {
  id: string
  productId: string
  name: string
  description: string
  bandwidth: string
  status: string
  price: number | null
  sla: string | null
  product: { name: string }
}

/** GET /api/services — katalog master layanan + harga/SLA (item 17) + jumlah instance aktif. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const status = params.get('status') || ''
    const q = (params.get('q') || '').trim().toLowerCase()

    const services = await prisma.service.findMany({ include: { product: { select: { name: true } } }, orderBy: { id: 'asc' } })
    const counts = await prisma.projectService.groupBy({ by: ['serviceId'], _count: { _all: true }, where: { status: 'Active' } })
    const rows = (services as ServiceRow[])
      .filter((s) => (status ? s.status === status : true))
      .filter((s) => (q ? `${s.id} ${s.name} ${s.description}`.toLowerCase().includes(q) : true))
      .map((s) => ({
        id: s.id,
        name: s.name,
        productId: s.productId,
        productName: s.product.name,
        description: s.description,
        bandwidth: s.bandwidth,
        status: s.status,
        price: s.price ?? null,
        sla: s.sla ?? null,
        activeInstances: counts.find((c) => c.serviceId === s.id)?._count._all || 0,
      }))
    return {
      rows,
      summary: {
        total: rows.length,
        active: rows.filter((r) => r.status === 'Active').length,
        priced: rows.filter((r) => r.price !== null).length,
        withSla: rows.filter((r) => r.sla).length,
      },
    }
  })
}

/** PATCH /api/services — ubah status / harga / SLA satu layanan. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'update')
    const parsed = serviceUpdateSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) throw new HttpError(400, 'Data layanan tidak valid', zodErrors(parsed.error))
    const { id, status, price, sla } = parsed.data
    const service = await prisma.service.findUnique({ where: { id } })
    if (!service) throw new HttpError(404, 'Layanan tidak ditemukan')

    await prisma.service.update({ where: { id }, data: { status: status ?? undefined, price: price ?? undefined, sla: sla ?? undefined } })

    const changes = [status ? `status → ${status}` : '', price !== undefined ? `harga → ${price ?? '—'}` : '', sla !== undefined ? `SLA → ${sla || '—'}` : ''].filter(Boolean)
    await logActivity(user.id, null, 'SERVICE', `Memperbarui layanan ${service.name} (${changes.join(', ')})`)
    return { ok: true, id }
  })
}
