import { HttpError, handle, requireUser } from '@/lib/api'
import { logActivity } from '@/lib/queries'
import { resolveEntity, SHEET_ENTITIES } from '@/lib/sheet-map'
import { importEntity, writeSyncLog, type SheetRow } from '@/lib/sheets'

export const dynamic = 'force-dynamic'

type ImportBody = { entity?: string; rows?: unknown }

/**
 * POST /api/integrations/sheets/import — dipanggil Apps Script `onEdit`/trigger.
 * Body: { entity, rows: [{ __id, __syncedAt, ...kolom }, ...] }
 * Respons: { applied, skipped, conflicts: [...] } — konflik tidak pernah menimpa data diam-diam.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const body = (await request.json().catch(() => ({}))) as ImportBody
    const entity = resolveEntity(body.entity)
    if (!entity) throw new HttpError(400, `Entity "${body.entity || ''}" tidak dikenal. Pilihan: ${Object.keys(SHEET_ENTITIES).join(', ')}`)
    if (!Array.isArray(body.rows)) throw new HttpError(400, 'Field rows wajib berupa array')
    if (body.rows.length > 2000) throw new HttpError(400, 'Maksimal 2000 baris per import')

    const rows = body.rows.filter((row): row is SheetRow => Boolean(row) && typeof row === 'object' && !Array.isArray(row))
    let outcome
    try {
      outcome = await importEntity(entity, rows)
    } catch (error) {
      await writeSyncLog({ entity: entity.key, direction: 'import', status: 'failed', message: error instanceof Error ? error.message : 'Import gagal', userId: user.id })
      throw error
    }

    const status = outcome.conflicts.length ? 'partial' : 'success'
    await writeSyncLog({
      entity: entity.key,
      direction: 'import',
      status,
      applied: outcome.applied,
      skipped: outcome.skipped,
      conflicts: outcome.conflicts.length,
      message: outcome.conflicts.length ? `${outcome.conflicts.length} konflik tidak ditimpa` : 'Import berhasil',
      userId: user.id,
    })
    if (outcome.applied) await logActivity(user.id, null, 'SHEET', `Import sheet ${entity.label}: ${outcome.applied} baris diperbarui, ${outcome.conflicts.length} konflik`)

    return { entity: entity.key, applied: outcome.applied, skipped: outcome.skipped, conflicts: outcome.conflicts, changedIds: outcome.changedIds }
  })
}
