import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { parseMeta } from '@/lib/documents'

export const dynamic = 'force-dynamic'

/** /api/documents/{id}/export — unduh isi dokumen sebagai teks (.txt). */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const parts = new URL(request.url).pathname.split('/').filter(Boolean)
    const doc = await prisma.document.findUnique({
      where: { id: parts[parts.length - 2] || '' },
      include: { project: { include: { customer: true } }, workOrder: { select: { number: true } } },
    })
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')
    const meta = parseMeta(doc.dataJson)
    const body =
      meta.text?.trim() ||
      [
        `${doc.type} ${doc.number}`,
        `Pelanggan: ${doc.project.customer.name}`,
        `Project: ${doc.project.code} — ${doc.project.name}`,
        doc.workOrder ? `Work order: ${doc.workOrder.number}` : null,
        doc.note ? `Catatan: ${doc.note}` : null,
        '',
        'Isi dokumen belum diisi. Unggah berkas atau tulis isi dokumen di detail dokumen.',
      ]
        .filter((line) => line !== null)
        .join('\n')
    const file = `${doc.number.replace(/\//g, '-')}.txt`
    return new Response(`\ufeff${body}`, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'content-disposition': `attachment; filename="${file}"`,
      },
    })
  })
}
