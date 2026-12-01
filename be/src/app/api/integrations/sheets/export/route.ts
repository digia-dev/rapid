import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { assertCan } from '@/lib/queries'
import { resolveEntity, SHEET_ENTITIES } from '@/lib/sheet-map'
import { exportEntity, exportPayload, writeSyncLog } from '@/lib/sheets'

export const dynamic = 'force-dynamic'

const SPREADSHEET_ID_KEY = 'spreadsheetId'

/**
 * GET /api/integrations/sheets/export?entity=work_order
 * → { entity, columns, rows, generatedAt } untuk ditulis Apps Script ke sheet.
 * GET /api/integrations/sheets/export  (tanpa entity) → konfigurasi + daftar entity.
 */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Reports', 'export')
    const entityParam = searchParams(request.url).get('entity')
    const spreadsheetId = (await prisma.setting.findUnique({ where: { key: SPREADSHEET_ID_KEY } }))?.value || null

    if (!entityParam) {
      return {
        entities: Object.values(SHEET_ENTITIES).map((e) => ({ key: e.key, label: e.label, columns: e.fields.map((f) => f.key) })),
        spreadsheetId,
        hint: 'Tambahkan ?entity=<key> untuk mengambil baris yang siap ditulis ke sheet.',
      }
    }
    const entity = resolveEntity(entityParam)
    if (!entity) throw new HttpError(400, `Entity "${entityParam}" tidak dikenal. Pilihan: ${Object.keys(SHEET_ENTITIES).join(', ')}`)

    const rows = await exportEntity(entity)
    const payload = { ...exportPayload(entity, rows), spreadsheetId }
    await writeSyncLog({ entity: entity.key, direction: 'export', status: 'success', applied: rows.length, message: 'Export siap ditulis ke sheet', userId: user.id })
    return payload
  })
}
