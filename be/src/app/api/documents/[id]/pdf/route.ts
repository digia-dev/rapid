import { HttpError, handle, requireUser } from '@/lib/api'
import { buildDocumentPdf } from '@/lib/pdf/document'
import { loadPdfInput } from '@/lib/pdf/data'

export const dynamic = 'force-dynamic'

function documentId(request: Request): string {
  const parts = new URL(request.url).pathname.split('/').filter(Boolean)
  return parts[parts.length - 2] || ''
}

/** Unduh dokumen sebagai PDF; ?preview=1 menampilkan langsung di browser. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const id = documentId(request)
    let loaded: Awaited<ReturnType<typeof loadPdfInput>>
    try {
      loaded = await loadPdfInput(request, id)
    } catch {
      throw new HttpError(404, 'Dokumen tidak ditemukan')
    }
    const bytes = await buildDocumentPdf(loaded.input)
    const filename = `${loaded.number.replace(/\//g, '-')}-${loaded.type}.pdf`
    const inline = new URL(request.url).searchParams.get('preview') === '1'
    return new Response(new Uint8Array(bytes), {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
        'cache-control': 'no-store',
      },
    })
  })
}
