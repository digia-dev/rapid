import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { DEFAULT_REPORT, isReportKey, REPORTS } from '@/lib/reports'
import { buildReport } from '@/lib/report-data'

export const dynamic = 'force-dynamic'

/** GET /api/reports?type=project — data laporan dari registry kanonik (item 29). */
export async function GET(request: Request) {
  return handle(async () => {
    await requireUser(request)
    const type = searchParams(request.url).get('type') || DEFAULT_REPORT
    // Jenis laporan tak dikenal ditolak eksplisit (bukan diam-diam jadi default).
    if (!isReportKey(type)) {
      throw new HttpError(400, `Jenis laporan "${type}" tidak dikenal. Pilihan: ${REPORTS.map((r) => r.key).join(', ')}`)
    }
    const data = await buildReport(type)
    return { ...data, type, label: REPORTS.find((r) => r.key === type)?.label }
  })
}
