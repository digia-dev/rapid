import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate } from '@/lib/format'
import { loadMeta, paginate } from '@/lib/queries'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const q = (params.get('q') || '').trim().toLowerCase()
    const status = params.get('status') || ''
    const where: Record<string, unknown> = {}
    if (status) where.status = status
    if (q) where.OR = [{ name: { contains: q } }, { customerId: { contains: q } }, { alias: { contains: q } }]

    const customers = await prisma.customer.findMany({
      where,
      include: {
        projects: { select: { id: true, code: true, status: true, progress: true } },
        projectServices: { select: { id: true, status: true, serviceId: true } },
      },
      orderBy: { name: 'asc' },
    })
    const rows = customers.map((c) => ({
      id: c.id,
      customerId: c.customerId,
      name: c.name,
      alias: c.alias,
      site: c.site,
      status: c.status,
      industry: c.industry,
      projectCount: c.projects.length,
      serviceCount: c.projectServices.length,
      activeServices: c.projectServices.filter((s) => s.status === 'Active').length,
    }))
    const result = paginate(rows, Number(params.get('page') || 1), Number(params.get('size') || 10))
    return {
      ...result,
      summary: { total: rows.length, active: rows.filter((r) => r.status === 'Active').length, services: rows.reduce((n, r) => n + r.serviceCount, 0) },
      meta: params.get('meta') === '1' ? await loadMeta() : undefined,
    }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const body = (await request.json().catch(() => ({}))) as { id?: string }
    if (!body.id) throw new HttpError(400, 'ID pelanggan wajib diisi')
    const customer = await prisma.customer.findUnique({
      where: { id: body.id },
      include: {
        projects: { include: { workOrders: { select: { id: true, statusId: true } } }, orderBy: { startDate: 'desc' } },
        projectServices: { include: { workOrders: { select: { id: true, number: true, statusId: true } } }, orderBy: { sid: 'asc' } },
      },
    })
    if (!customer) throw new HttpError(404, 'Pelanggan tidak ditemukan')
    return {
      id: customer.id,
      customerId: customer.customerId,
      name: customer.name,
      alias: customer.alias,
      site: customer.site,
      status: customer.status,
      note: customer.note,
      projects: customer.projects.map((p) => ({
        id: p.id,
        code: p.code,
        status: p.status,
        progress: p.progress,
        workOrders: p.workOrders.length,
        activeWorkOrders: p.workOrders.filter((w) => w.statusId !== 'done').length,
        date: isoDate(p.startDate),
      })),
      services: customer.projectServices.map((s) => ({
        id: s.id,
        sid: s.sid,
        serviceId: s.serviceId,
        serviceName: s.serviceName,
        capacity: s.capacity,
        status: s.status,
        vlan: s.vlan,
        router: s.router,
        bgpNeighbor: s.bgpNeighbor,
        asn: s.asn,
        workOrderCount: s.workOrders.length,
        openWorkOrders: s.workOrders.filter((w) => w.statusId !== 'done').length,
      })),
    }
  })
}
