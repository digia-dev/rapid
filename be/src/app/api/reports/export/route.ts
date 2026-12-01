import { handle, requireUser, searchParams, HttpError } from '@/lib/api'
import { assertCan } from '@/lib/queries'
import { EXPORT_FORMATS, isReportKey, reportLabel, REPORTS, toCsv, type ExportFormat } from '@/lib/reports'
import { buildReport } from '@/lib/report-data'

export const dynamic = 'force-dynamic'

/**
 * GET /api/reports/export?type=project&format=csv — ekspor terpadu (item 30).
 * Format yang didukung: csv (default) dan json. Excel/PDF belum ada → 400 dengan pesan jelas.
 */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Reports', 'export')
    const params = searchParams(request.url)
    const type = params.get('type') || 'project'
    const format = (params.get('format') || 'csv').toLowerCase()

    if (!isReportKey(type)) {
      throw new HttpError(400, `Jenis laporan "${type}" tidak dikenal. Pilihan: ${REPORTS.map((r) => r.key).join(', ')}`)
    }
    if (!EXPORT_FORMATS.includes(format as ExportFormat)) {
      throw new HttpError(400, `Format "${format}" belum didukung. Tersedia: ${EXPORT_FORMATS.join(', ')}. Ekspor Excel/PDF belum tersedia — gunakan CSV lalu buka di aplikasi lain.`)
    }

    const data = await buildReport(type)
    const label = reportLabel(type)
    const fileBase = `laporan-${type}-${new Date().toISOString().slice(0, 10)}`

    if (format === 'json') {
      return new Response(JSON.stringify({ type, label, generatedAt: new Date().toISOString(), ...data }, null, 2), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': `attachment; filename="${fileBase}.json"`,
        },
      })
    }

    const body = toCsv(data.table.headers, data.table.rows)
    return new Response(`\uFEFF${body}`, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${fileBase}.csv"`,
      },
    })
  })
}
