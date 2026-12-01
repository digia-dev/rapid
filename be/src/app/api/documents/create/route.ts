import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { isoDate, nextDocNumber, titleCase } from '@/lib/format'
import { assertCan, logActivity } from '@/lib/queries'
import { documentSchema, zodErrors } from '@/lib/validators'
import { buildDocumentText } from '@/lib/pdf/document'
import { loadPdfInput } from '@/lib/pdf/data'

export const dynamic = 'force-dynamic'

/**
 * Generate dokumen baru (QUO/PO/MSA/FAB/BAST/RPT).
 * - Berdasarkan work order (`workOrderId`) — pilihan di UI memakai nomor WO.
 * - Isi dokumen langsung disusun dari data templat (pelanggan, layanan, tarif),
 *   sehingga hasil generate sudah terisi dan langsung bisa dilihat/diunduh sebagai PDF.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Documents', 'generate')
    const body = await request.json().catch(() => ({}))
    const parsed = documentSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data dokumen belum lengkap', zodErrors(parsed.error))
    const input = parsed.data

    let projectId = input.projectId
    let workOrderId = input.workOrderId || null
    if (input.workOrderId) {
      const wo = await prisma.workOrder.findUnique({ where: { id: input.workOrderId }, select: { id: true, projectId: true } })
      if (!wo) throw new HttpError(404, 'Work order tidak ditemukan')
      projectId = wo.projectId
      workOrderId = wo.id
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } })
    if (!project) throw new HttpError(404, 'Project tidak ditemukan')
    const existingNumbers = (await prisma.document.findMany({ where: { type: input.type }, select: { number: true } })).map((d) => d.number)
    const number = await nextDocNumber(input.type, existingNumbers)
    const created = await prisma.document.create({
      data: {
        id: `D${Date.now().toString(36)}`,
        number,
        type: input.type,
        projectId: project.id,
        workOrderId,
        status: 'draft',
        version: 1,
        creatorId: user.id,
        date: new Date(),
        note: input.note || `Dokumen ${titleCase(input.type)} digenerate${workOrderId ? ' dari work order' : ''}`,
        dataJson: JSON.stringify({ source: workOrderId ? 'generate work order' : 'manual', createdBy: user.name }),
      },
    })

    // Susun isi dari templat agar dokumen tidak kosong saat dibuka.
    try {
      const { input: template } = await loadPdfInput(request, created.id)
      const meta = JSON.parse(created.dataJson || '{}') as Record<string, unknown>
      meta.text = buildDocumentText(template)
      meta.generatedAt = new Date().toISOString()
      await prisma.document.update({ where: { id: created.id }, data: { dataJson: JSON.stringify(meta) } })
    } catch {
      // Gagal menyusun templat: dokumen tetap terbuat, isi bisa dilengkapi lewat Edit.
    }

    await logActivity(user.id, project.id, 'DOCUMENT', `Membuat dokumen ${created.number} (${titleCase(input.type)})`)
    return { id: created.id, number: created.number, date: isoDate(created.date) }
  })
}
