import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { parseMeta, type DocFile } from '@/lib/documents'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 6 * 1024 * 1024
const ALLOWED = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]

/** Id dokumen = segmen sebelum "files". */
function documentId(request: Request): string {
  const parts = new URL(request.url).pathname.split('/').filter(Boolean)
  return parts[parts.length - 2] || ''
}

/** Baca file dari data URL `data:<mime>;base64,<isi>`. */
function decodeDataUrl(dataUrl: string): { mime: string; bytes: Buffer } {
  const match = /^data:([^;,]+)?;base64,(.*)$/s.exec(dataUrl)
  if (!match) throw new HttpError(400, 'Format file tidak dikenali')
  return { mime: match[1] || 'application/octet-stream', bytes: Buffer.from(match[2], 'base64') }
}

/** Unggah lampiran (PDF, gambar, TXT/CSV, DOCX, XLSX) maks. 6 MB. */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Documents', 'update')
    const id = documentId(request)
    const doc = await prisma.document.findUnique({ where: { id } })
    if (!doc) throw new HttpError(404, 'Dokumen tidak ditemukan')

    const body = (await request.json().catch(() => ({}))) as { name?: string; dataUrl?: string }
    const name = (body.name || '').trim()
    if (!name) throw new HttpError(400, 'Nama file wajib diisi')
    const decoded = decodeDataUrl(body.dataUrl || '')
    if (!ALLOWED.includes(decoded.mime)) throw new HttpError(400, 'Tipe file tidak didukung. Gunakan PDF, JPG/PNG, TXT/CSV, DOCX, atau XLSX.')
    if (decoded.bytes.length > MAX_BYTES) throw new HttpError(400, 'Ukuran file maksimal 6 MB')

    const meta = parseMeta(doc.dataJson)
    const file: DocFile = {
      id: `F${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name,
      mime: decoded.mime,
      size: decoded.bytes.length,
      uploadedBy: user.name,
      at: new Date().toISOString(),
      dataUrl: body.dataUrl as string,
    }
    meta.files = [...(meta.files || []), file]
    await prisma.document.update({ where: { id }, data: { dataJson: JSON.stringify(meta) } })
    await logActivity(user.id, doc.projectId, 'DOCUMENT', `Mengunggah ${name} ke dokumen ${doc.number}`)
    const { dataUrl: _omit, ...summary } = file
    return summary
  })
}
