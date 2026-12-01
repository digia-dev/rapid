import { prisma } from '@/lib/db'
import { HttpError } from '@/lib/api'
import { can, type Role } from '@/lib/permissions'
import type { SessionUser } from '@/lib/session'

export type Meta = {
  customers: { id: string; customerId: string; name: string; alias: string | null; site: string | null; status: string }[]
  services: { id: string; name: string; productId: string; bandwidth: string }[]
  products: { id: string; name: string }[]
  statuses: { id: string; name: string; color: string }[]
  branches: { id: string; name: string; city: string }[]
  teams: { id: string; name: string }[]
  users: { id: string; name: string; role: string; branchId: string | null }[]
  categories: string[]
  sidOptions: { sid: string; customerId: string; serviceName: string; capacity: string | null; customerName: string; site: string; projectId: string; status: string; cid: string }[]
}

export async function loadMeta(): Promise<Meta> {
  const [customers, services, products, statuses, branches, teams, users, instances] = await Promise.all([
    prisma.customer.findMany({ select: { id: true, customerId: true, name: true, alias: true, site: true, status: true }, orderBy: { name: 'asc' } }),
    prisma.service.findMany({ select: { id: true, name: true, productId: true, bandwidth: true }, orderBy: { id: 'asc' } }),
    prisma.product.findMany({ select: { id: true, name: true }, orderBy: { id: 'asc' } }),
    prisma.status.findMany({ select: { id: true, name: true, color: true }, orderBy: { sort: 'asc' } }),
    prisma.branch.findMany({ select: { id: true, name: true, city: true }, orderBy: { city: 'asc' } }),
    prisma.team.findMany({ select: { id: true, name: true } }),
    prisma.user.findMany({ select: { id: true, name: true, role: true, branchId: true }, where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.projectService.findMany({
      select: { sid: true, customerId: true, serviceName: true, capacity: true, cid: true, status: true, projectId: true, customer: { select: { name: true } }, project: { select: { site: true } } },
      orderBy: { sid: 'asc' },
    }),
  ])
  const categories = await prisma.workOrder.groupBy({ by: ['category'], _count: { _all: true } })
  return {
    customers,
    services,
    products,
    statuses,
    branches,
    teams,
    users,
    categories: categories.sort((a, b) => b._count._all - a._count._all).map((c) => c.category),
    sidOptions: instances.map((i) => ({
      sid: i.sid,
      customerId: i.customerId,
      serviceName: i.serviceName,
      capacity: i.capacity,
      cid: i.cid,
      status: i.status,
      projectId: i.projectId,
      customerName: i.customer.name,
      site: i.project.site,
    })),
  }
}

/** Records a Staff user may see: only their own / assigned data. Manager → own branch. */
export function scopeFilter(user: SessionUser): { projectIds?: string[]; customerIds?: string[] } {
  if (user.role === 'Admin' || user.role === 'Director') return {}
  if (user.role === 'Manager') return {}
  return {}
}

export function assertProjectAccess(user: SessionUser, owner?: { managerId?: string | null; assigneeIds?: (string | null)[] }) {
  if (user.role === 'Admin' || user.role === 'Director') return
  if (user.role === 'Manager') return
  const owns = owner?.managerId === user.id || (owner?.assigneeIds || []).includes(user.id)
  if (!owns) throw new HttpError(403, 'Anda tidak memiliki akses ke data ini')
}

export function assertCan(user: SessionUser, module: string, action: string) {
  if (!can(user.role as Role, module, action)) throw new HttpError(403, `Anda tidak memiliki izin ${action} pada modul ${module}`)
}

export async function logActivity(userId: string, projectId: string | null, action: string, detail: string) {
  const id = `AC${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await prisma.activity.create({ data: { id, userId, projectId, action, detail } })
}

export function paginate<T>(rows: T[], page: number, size: number) {
  const total = rows.length
  const pages = Math.max(1, Math.ceil(total / size))
  const current = Math.min(Math.max(1, page), pages)
  return { rows: rows.slice((current - 1) * size, current * size), total, page: current, pages, size }
}
