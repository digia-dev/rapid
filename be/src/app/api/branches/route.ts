import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { branchUpdateSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

/** GET /api/branches — master cabang (Pengaturan → Company) + jumlah project/user/aset. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const branches = await prisma.branch.findMany({ orderBy: [{ status: 'asc' }, { city: 'asc' }] })
    const [projects, users, workOrders, customers, assets] = await Promise.all([
      prisma.project.groupBy({ by: ['branchId'], _count: { _all: true } }),
      prisma.user.groupBy({ by: ['branchId'], _count: { _all: true }, where: { active: true } }),
      prisma.workOrder.groupBy({ by: ['branchId'], _count: { _all: true } }),
      prisma.customer.groupBy({ by: ['branchId'], _count: { _all: true } }),
      prisma.asset.groupBy({ by: ['branchId'], _count: { _all: true } }),
    ])
    const count = (rows: { branchId: string | null; _count: { _all: number } }[], id: string) => rows.find((r) => r.branchId === id)?._count._all || 0
    const rows = branches.map((b) => ({
      id: b.id,
      name: b.name,
      city: b.city,
      address: b.address,
      province: b.province,
      status: b.status,
      projectCount: count(projects, b.id),
      userCount: count(users, b.id),
      workOrderCount: count(workOrders, b.id),
      customerCount: count(customers, b.id),
      assetCount: count(assets, b.id),
    }))
    return {
      rows,
      summary: {
        total: rows.length,
        active: rows.filter((r) => r.status === 'Active').length,
        inactive: rows.filter((r) => r.status !== 'Active').length,
        projects: rows.reduce((n, r) => n + r.projectCount, 0),
        users: rows.reduce((n, r) => n + r.userCount, 0),
      },
    }
  })
}

/** PATCH /api/branches — ubah status aktif / data dasar cabang. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'update')
    const parsed = branchUpdateSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) throw new HttpError(400, 'Data cabang tidak valid', zodErrors(parsed.error))
    const { id, status, name, address, province } = parsed.data
    const branch = await prisma.branch.findUnique({ where: { id } })
    if (!branch) throw new HttpError(404, 'Cabang tidak ditemukan')

    const updated = await prisma.branch.update({
      where: { id },
      data: {
        status: status ?? undefined,
        name: name ?? undefined,
        address: address === undefined ? undefined : address,
        province: province === undefined ? undefined : province,
      },
    })
    const changes = [status ? `status → ${status}` : '', name && name !== branch.name ? 'nama' : '', address !== undefined ? 'alamat' : '', province !== undefined ? 'provinsi' : ''].filter(Boolean)
    await logActivity(user.id, null, 'BRANCH', `Memperbarui cabang ${updated.city}${changes.length ? ` (${changes.join(', ')})` : ''}`)
    return { ok: true, id, status: updated.status }
  })
}
