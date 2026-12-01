import { prisma } from '@/lib/db'
import { handle, requireUser, searchParams } from '@/lib/api'
import { isoDate, titleCase } from '@/lib/format'
import { paginate } from '@/lib/queries'
import { parseMeta } from '@/lib/documents'

export const dynamic = 'force-dynamic'

/** Tipe yang ditampilkan sebagai tab di popup pelanggan. */
const DOC_TABS = ['QUO', 'MSA', 'FAB', 'BAST'] as const

/**
 * Dokumen dikelompokkan per pelanggan.
 * ?customerId=XXX → ringkasan tab tipe (jumlah + jumlah pending + tanggal terakhir).
 * Tanpa parameter → daftar pelanggan beserta jumlah dokumen per tipe.
 */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const key = params.get('customerId')
    const customerWhere = (value: string) => ({ customer: { is: { OR: [{ customerId: value }, { id: value }] } } })

    if (key) {
      const customer = await prisma.customer.findFirst({
        where: { OR: [{ customerId: key }, { id: key }] },
        select: { id: true, customerId: true, name: true },
      })
      const docs = await prisma.document.findMany({
        where: { project: customerWhere(key) },
        orderBy: { date: 'desc' },
      })
      return {
        customer,
        groups: DOC_TABS.map((type) => {
          const rows = docs.filter((d) => d.type === type)
          return {
            type,
            label: titleCase(type),
            total: rows.length,
            pending: rows.filter((d) => d.status === 'pending' || d.status === 'draft').length,
            lastDate: rows[0] ? isoDate(rows[0].date) : null,
            hasFiles: rows.some((d) => (parseMeta(d.dataJson).files || []).length > 0),
          }
        }),
        other: docs.filter((d) => !(DOC_TABS as readonly string[]).includes(d.type)).length,
      }
    }

    const q = (params.get('q') || '').trim().toLowerCase()
    const [customers, docs] = await Promise.all([
      prisma.customer.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { projects: true } } } }),
      prisma.document.findMany({
        select: { type: true, status: true, date: true, project: { select: { customerId: true, customer: { select: { id: true } } } } },
        orderBy: { date: 'desc' },
      }),
    ])

    const rows = customers
      .map((customer) => {
        const mine = docs.filter((d) => d.project.customer.id === customer.id)
        const count = (type: string) => mine.filter((d) => d.type === type).length
        return {
          id: customer.id,
          customerId: customer.customerId,
          name: customer.name,
          site: customer.site,
          projectCount: customer._count.projects,
          total: mine.length,
          pending: mine.filter((d) => d.status === 'pending' || d.status === 'draft').length,
          lastDate: mine[0]?.date ? isoDate(mine[0].date) : null,
          types: DOC_TABS.map((type) => ({ type, count: count(type) })),
        }
      })
      .filter((row) => (q ? `${row.name} ${row.customerId} ${row.site || ''}`.toLowerCase().includes(q) : true))
      .filter((row) => (params.get('withDocs') === '1' ? row.total > 0 : true))

    const page = paginate(rows, Number(params.get('page') || 1), Number(params.get('size') || 15))
    return {
      ...page,
      summary: {
        customers: rows.length,
        withDocs: rows.filter((r) => r.total > 0).length,
        total: rows.reduce((sum, r) => sum + r.total, 0),
        pending: rows.reduce((sum, r) => sum + r.pending, 0),
      },
    }
  })
}
