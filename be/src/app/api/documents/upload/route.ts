import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { nextDocNumber, titleCase } from '@/lib/format'
import { parseMeta, type DocFile } from '@/lib/documents'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 8 * 1024 * 1024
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
const TYPES = ['QUO', 'MSA', 'FAB', 'BAST']

function decodeDataUrl(dataUrl: string): { mime: string; bytes: Buffer } {
  const match = /^data:([^;,]+)?;base64,(.*)$/s.exec(dataUrl)
  if (!match) throw new HttpError(400, 'Format file tidak dikenali')
  return { mime: match[1] || 'application/octet-stream', bytes: Buffer.from(match[2], 'base64') }
}

/**
 * Unggah berkas dokumen ke work order dengan tipe tertentu (QUO/MSA/FAB/BAST).
 * Bila work order belum punya dokumen bertipe itu, dokumen baru dibuat (nomor otomatis, status draft),
 * sehingga berkas yang sudah ditandatangani tetap tercatat di daftar dokumen pelanggan.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Documents', 'update')
    const body = (await request.json().catch(() => ({}))) as {
      workOrderId?: string
      type?: string
      name?: string
      dataUrl?: string
      note?: string
    }
    const type = (body.type || '').toUpperCase()
    if (!TYPES.includes(type)) throw new HttpError(400, 'Tipe dokumen harus QUO, MSA, FAB, atau BAST')
    if (!body.workOrderId) throw new HttpError(400, 'Work order wajib dipilih')
    const wo = await prisma.workOrder.findUnique({ where: { id: body.workOrderId }, select: { id: true, number: true, projectId: true } })
    if (!wo) throw new HttpError(404, 'Work order tidak ditemukan')

    const name = (body.name || '').trim()
    if (!name) throw new HttpError(400, 'Nama file wajib diisi')
    const decoded = decodeDataUrl(body.dataUrl || '')
    if (!ALLOWED.includes(decoded.mime)) throw new HttpError(400, 'Tipe file tidak didukung. Gunakan PDF, JPG/PNG, TXT/CSV, DOCX, atau XLSX.')
    if (decoded.bytes.length > MAX_BYTES) throw new HttpError(400, 'Ukuran file maksimal 8 MB')

    const existing = await prisma.document.findFirst({
      where: { workOrderId: wo.id, type },
      orderBy: { date: 'desc' },
    })
    let doc = existing
    let created = false
    if (!doc) {
      const current = (await prisma.document.findMany({ where: { type }, select: { number: true } })).map((d) => d.number)
      doc = await prisma.document.create({
        data: {
          id: `D${Date.now().toString(36)}`,
          number: await nextDocNumber(type, current),
          type,
          projectId: wo.projectId,
          workOrderId: wo.id,
          status: 'draft',
          version: 1,
          creatorId: user.id,
          date: new Date(),
          note: body.note?.trim() || `Berkas ${titleCase(type)} diunggah untuk ${wo.number}`,
          dataJson: JSON.stringify({ source: 'upload' }),
        },
      })
      created = true
    }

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
    await prisma.document.update({ where: { id: doc.id }, data: { dataJson: JSON.stringify(meta) } })
    await logActivity(user.id, wo.projectId, 'DOCUMENT', `Mengunggah ${name} ke ${type} ${doc.number} (${wo.number})`)
    return { documentId: doc.id, number: doc.number, type, created, file: { id: file.id, name: file.name, size: file.size } }
  })
}
