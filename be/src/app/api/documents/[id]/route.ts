import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { titleCase } from '@/lib/format'
import { documentIdFrom, findDocument, parseMeta, toDocumentRow, DOCUMENT_INCLUDE } from '@/lib/documents'

export const dynamic = 'force-dynamic'

/** Detail satu dokumen: isi teks + daftar lampiran (tanpa data biner). */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const doc = await findDocument(documentIdFrom(request))
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')
    const meta = parseMeta(doc.dataJson)
    return { ...toDocumentRow(doc), text: meta.text || '', source: meta.source || null }
  })
}

/** Ubah status/versi/catatan/isi teks dokumen. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Documents', 'update')
    const doc = await findDocument(documentIdFrom(request))
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const meta = parseMeta(doc.dataJson)
    const data: Record<string, unknown> = {}

    if (typeof body.status === 'string') {
      const status = body.status.trim()
      if (!['draft', 'pending', 'issued', 'selesai', 'batal'].includes(status)) throw new HttpError(400, 'Status dokumen tidak valid')
      data.status = status
    }
    if (typeof body.note === 'string') data.note = body.note.trim()
    if (typeof body.text === 'string') meta.text = body.text
    if (typeof body.version === 'number' || typeof body.version === 'string') {
      const version = Number(body.version)
      if (!Number.isInteger(version) || version < 1) throw new HttpError(400, 'Versi harus angka ≥ 1')
      data.version = version
    }
    if (meta.text !== (parseMeta(doc.dataJson).text || '')) meta.updatedBy = user.name
    if (Object.keys(meta).length) {
      meta.updatedAt = new Date().toISOString()
      data.dataJson = JSON.stringify(meta)
    }
    if (!Object.keys(data).length) throw new HttpError(400, 'Tidak ada perubahan yang dikirim')

    const updated = await prisma.document.update({ where: { id: doc.id }, data, include: DOCUMENT_INCLUDE })
    await logActivity(user.id, doc.projectId, 'DOCUMENT', `Memperbarui dokumen ${doc.number} (${titleCase(doc.type)})`)
    return toDocumentRow(updated)
  })
}

/** Hapus dokumen project (MSA/FAB/BAST/QUO/PO). Alasan wajib dicatat di audit. */
export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Documents', 'delete')
    const id = documentIdFrom(request)
    const doc = await prisma.document.findUnique({ where: { id } })
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')
    const body = await request.json().catch(() => ({}))
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
    if (!reason) throw new HttpError(400, 'Alasan penghapusan wajib diisi')
    await prisma.document.delete({ where: { id } })
    await logActivity(user.id, doc.projectId, 'DOCUMENT', `Menghapus dokumen ${doc.number} (${titleCase(doc.type)}) — ${reason}`)
    return { id, number: doc.number }
  })
}
