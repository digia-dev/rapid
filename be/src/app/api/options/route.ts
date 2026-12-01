import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity, loadMeta } from '@/lib/queries'
import { isoDate } from '@/lib/format'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const meta = await loadMeta()
    const [customers, branches, statuses, servicesAll, products] = await Promise.all([
      prisma.customer.findMany({ select: { id: true, name: true, customerId: true, status: true }, orderBy: { name: 'asc' } }),
      prisma.branch.findMany({ select: { id: true, city: true, name: true } }),
      prisma.status.findMany({ select: { id: true, name: true, color: true }, orderBy: { sort: 'asc' } }),
      prisma.service.findMany({ select: { id: true, name: true, productId: true, bandwidth: true, description: true, status: true }, orderBy: { id: 'asc' } }),
      prisma.product.findMany({ select: { id: true, name: true }, orderBy: { id: 'asc' } }),
    ])
    const counts = await prisma.projectService.groupBy({ by: ['serviceId'], _count: { _all: true } })
    return {
      customers,
      customersRaw: meta.customers,
      // `services` = katalog produk (dipakai dropdown jenis layanan), `sidOptions` = layanan aktif per pelanggan.
      services: meta.services,
      sidOptions: meta.sidOptions,
      branches,
      statuses,
      catalog: servicesAll.map((s) => ({
        ...s,
        instanceCount: counts.find((c) => c.serviceId === s.id)?._count._all || 0,
      })),
      products,
      teams: meta.teams,
      users: meta.users,
      categories: meta.categories,
    }
  })
}
