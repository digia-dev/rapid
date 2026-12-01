import { prisma } from '@/lib/db'
import { handle, requireUser, searchParams } from '@/lib/api'
import { loadMeta, paginate } from '@/lib/queries'
import { projectInclude, toProjectRow } from '@/lib/serializers/project'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const where: Record<string, unknown> = {}
    const status = params.get('status')
    const customerId = params.get('customerId')
    const q = (params.get('q') || '').trim().toLowerCase()
    if (status) where.status = status
    if (customerId) where.customerId = customerId
    if (params.get('mine') === '1') where.managerId = (await requireUser(request)).id
    const stage = params.get('stage')
    if (stage) where.stage = stage
    if (q) where.OR = [{ code: { contains: q } }, { name: { contains: q } }, { site: { contains: q } }, { customer: { name: { contains: q } } }]
    const projects = await prisma.project.findMany({ where, include: projectInclude, orderBy: [{ status: 'asc' }, { dueDate: 'asc' }] })
    const managers = await prisma.user.findMany({ select: { id: true, name: true } })
    const managerName = (id: string | null) => managers.find((m) => m.id === id)?.name || null
    const mapped = projects.map((p) => toProjectRow(p, managerName(p.managerId)))
    const filtered = q
      ? mapped.filter((row) => {
          const haystack = [row.code, row.name, row.site, row.customer.name, row.stage, ...row.serviceNames].join(' ').toLowerCase()
          return haystack.includes(q)
        })
      : mapped
    const page = paginate(filtered, Number(params.get('page') || 1), Number(params.get('size') || 15))
    return {
      ...page,
      summary: {
        total: filtered.length,
        aktif: filtered.filter((m) => m.status === 'aktif').length,
        selesai: filtered.filter((m) => m.status === 'selesai').length,
        ditahan: filtered.filter((m) => m.status === 'ditahan').length,
        batal: filtered.filter((m) => m.status === 'batal').length,
        draft: filtered.filter((m) => m.status === 'draft').length,
        overdue: filtered.filter((m) => m.overdue).length,
        customerCount: new Set(filtered.map((m) => m.customer.id)).size,
        byStage: STAGE_LIST.map((stage) => ({ stage, count: filtered.filter((m) => m.stage === stage).length })),
        byPriority: ['Critical', 'High', 'Medium', 'Low'].map((priority) => ({ priority, count: filtered.filter((m) => m.priority === priority).length })),
      },
      stageOptions: STAGE_LIST,
      meta: await loadMeta(),
    }
  })
}

const STAGE_LIST = [
  'Request Received', 'Data Verification', 'Survey', 'Survey Review', 'Feasibility Review',
  'Document Preparation', 'Approval', 'Work Order', 'Scheduling', 'Execution', 'Verification', 'BAST', 'Completed',
]
