import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate } from '@/lib/format'
import { assertCan, logActivity } from '@/lib/queries'
import { customerSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

const include = {
  projects: { include: { workOrders: { select: { id: true, statusId: true } } }, orderBy: { startDate: 'desc' } },
  projectServices: { include: { workOrders: { select: { id: true, number: true, statusId: true } } }, orderBy: { sid: 'asc' } },
} as const

function toDetail(customer: {
  id: string
  customerId: string
  name: string
  alias: string | null
  site: string | null
  status: string
  industry?: string | null
  note: string | null
  npwp?: string | null
  picName?: string | null
  picPhone?: string | null
  projects: { id: string; code: string; status: string; progress: number; startDate: Date; workOrders: { id: string; statusId: string }[] }[]
  projectServices: { id: string; sid: string; serviceId: string; serviceName: string; capacity: string | null; status: string; vlan: string | null; router: string | null; bgpNeighbor: string | null; asn: string | null; workOrders: { id: string; number: string; statusId: string }[] }[]
}) {
  return {
    id: customer.id,
    customerId: customer.customerId,
    name: customer.name,
    alias: customer.alias,
    site: customer.site,
    status: customer.status,
    industry: customer.industry ?? null,
    note: customer.note,
    npwp: customer.npwp ?? null,
    picName: customer.picName ?? null,
    picPhone: customer.picPhone ?? null,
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
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireUser(request)
    const { id } = await params
    // Terima id internal maupun Customer ID publik (mis. 31740181).
    const customer = await prisma.customer.findFirst({ where: { OR: [{ id }, { customerId: id }] }, include })
    if (!customer) throw new HttpError(404, 'Pelanggan tidak ditemukan')
    void searchParams(request.url)
    return toDetail(customer)
  })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Customers', 'update')
    const { id } = await params
    const body = await request.json().catch(() => ({}))
    const parsed = customerSchema.partial().safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data pelanggan tidak valid', zodErrors(parsed.error))
    const existing = await prisma.customer.findFirst({ where: { OR: [{ id }, { customerId: id }] } })
    if (!existing) throw new HttpError(404, 'Pelanggan tidak ditemukan')
    const input = parsed.data
    if (input.customerId && input.customerId !== existing.customerId) {
      const clash = await prisma.customer.findUnique({ where: { customerId: input.customerId } })
      if (clash) throw new HttpError(400, 'CID sudah dipakai pelanggan lain', { customerId: 'CID sudah dipakai' })
    }
    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        customerId: input.customerId ?? undefined,
        name: input.name ?? undefined,
        alias: input.alias ?? undefined,
        status: input.status ?? undefined,
        note: input.note ?? undefined,
        site: input.site ?? undefined,
        industry: input.industry ?? undefined,
        npwp: input.npwp ?? undefined,
        picName: input.picName ?? undefined,
        picPhone: input.picPhone ?? undefined,
        branchId: input.branchId ?? undefined,
      },
      include,
    })
    await logActivity(user.id, null, 'CUSTOMER', `Memperbarui data pelanggan ${updated.customerId} — ${updated.name}`)
    return toDetail(updated)
  })
}
