import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { parseMeta } from '@/lib/documents'

export const dynamic = 'force-dynamic'

/** Bagian akhir URL: /api/documents/{id}/files/{fileId} */
function urlParts(request: Request) {
  const parts = new URL(request.url).pathname.split('/').filter(Boolean)
  return { documentId: parts[parts.length - 3] || '', fileId: decodeURIComponent(parts[parts.length - 1] || '') }
}

function decodeDataUrl(dataUrl: string): { mime: string; bytes: Buffer } {
  const match = /^data:([^;,]+)?;base64,(.*)$/s.exec(dataUrl)
  if (!match) throw new HttpError(400, 'Format file tidak dikenali')
  return { mime: match[1] || 'application/octet-stream', bytes: Buffer.from(match[2], 'base64') }
}

/** Unduh lampiran dokumen. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const { documentId, fileId } = urlParts(request)
    const doc = await prisma.document.findUnique({ where: { id: documentId } })
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')
    const meta = parseMeta(doc.dataJson)
    const file = (meta.files || []).find((f) => f.id === fileId)
    if (!file) throw new HttpError(404, 'File tidak ditemukan')
    const { mime, bytes } = decodeDataUrl(file.dataUrl)
    const safeName = file.name.replace(/["\\\r\n]/g, '_')
    return new Response(new Uint8Array(bytes), {
      headers: {
        'content-type': mime,
        'content-length': String(bytes.length),
        'content-disposition': `attachment; filename="${safeName}"`,
        'cache-control': 'private, max-age=60',
      },
    })
  })
}

/** Hapus satu lampiran. */
export async function DELETE(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Documents', 'update')
    const { documentId, fileId } = urlParts(request)
    const doc = await prisma.document.findUnique({ where: { id: documentId } })
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')
    const meta = parseMeta(doc.dataJson)
    const target = (meta.files || []).find((f) => f.id === fileId)
    if (!target) throw new HttpError(404, 'File tidak ditemukan')
    meta.files = (meta.files || []).filter((f) => f.id !== fileId)
    await prisma.document.update({ where: { id: documentId }, data: { dataJson: JSON.stringify(meta) } })
    await logActivity(user.id, doc.projectId, 'DOCUMENT', `Menghapus lampiran ${target.name} dari dokumen ${doc.number}`)
    return { id: fileId }
  })
}
