import { prisma } from '@/lib/db'
import { handle, requireUser, searchParams } from '@/lib/api'
import { titleCase } from '@/lib/format'
import { loadMeta, paginate } from '@/lib/queries'
import { DOCUMENT_INCLUDE, toDocumentRow } from '@/lib/documents'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const params = searchParams(request.url)
    const where: Record<string, unknown> = {}
    if (params.get('status')) where.status = params.get('status')
    if (params.get('type')) where.type = params.get('type')
    // Pelanggan: Customer.customerId (mis. 31740168) atau id internal.
    const customerKey = params.get('customerId')
    if (customerKey) where.project = { customer: { OR: [{ customerId: customerKey }, { id: customerKey }] } }
    const q = (params.get('q') || '').trim().toLowerCase()
    if (q) where.OR = [{ number: { contains: q } }, { project: { customer: { name: { contains: q } } } }]
    const docs = await prisma.document.findMany({ where, include: DOCUMENT_INCLUDE, orderBy: { date: 'desc' } })
    const rows = docs.map(toDocumentRow)
    const page = paginate(rows, Number(params.get('page') || 1), Number(params.get('size') || 15))
    return {
      ...page,
      byType: ['QUO', 'PO', 'MSA', 'FAB', 'BAST'].map((type) => ({
        type,
        label: titleCase(type),
        total: rows.filter((r) => r.type === type).length,
        done: rows.filter((r) => r.type === type && ['issued', 'selesai'].includes(r.status)).length,
        pending: rows.filter((r) => r.type === type && r.status === 'pending').length,
      })),
      meta: await loadMeta(),
      canGenerate: (await requireUser(request)).role !== 'Staff',
    }
  })
}
