import { prisma } from '@/lib/db'
import { handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const [settings, teams, servicesCatalog, products, roles] = await Promise.all([
      prisma.setting.findMany(),
      prisma.team.findMany(),
      prisma.service.findMany({ include: { product: { select: { name: true } } }, orderBy: { id: 'asc' } }),
      prisma.product.findMany({ orderBy: { id: 'asc' } }),
      Promise.resolve(['Admin', 'Director', 'Manager', 'Staff']),
    ])
    const counts = await prisma.projectService.groupBy({ by: ['serviceId'], _count: { _all: true }, where: { status: 'Active' } })
    const instances = await prisma.projectService.groupBy({ by: ['productId'], _count: { _all: true }, where: { status: 'Active' } })
    return {
      settings: Object.fromEntries(settings.map((s) => [s.key, s.value])),
      teams,
      services: servicesCatalog.map((s) => ({
        id: s.id,
        name: s.name,
        productId: s.productId,
        productName: s.product.name,
        description: s.description,
        bandwidth: s.bandwidth,
        status: s.status,
        activeInstances: counts.find((c) => c.serviceId === s.id)?._count._all || 0,
      })),
      products: products.map((p) => ({ ...p, activeInstances: instances.find((i) => i.productId === p.id)?._count._all || 0 })),
      roles,
    }
  })
}

/** Save one or more settings (key → value). */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'update')
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const entries = Object.entries(body).filter(([key, value]) => key && typeof value === 'string')
    for (const [key, value] of entries) {
      await prisma.setting.upsert({ where: { key }, update: { value: value as string }, create: { key, value: value as string } })
    }
    await logActivity(user.id, null, 'SETTINGS', `Memperbarui ${entries.length} pengaturan: ${entries.map(([k]) => k).join(', ')}`)
    return { ok: true, updated: entries.length }
  })
}
