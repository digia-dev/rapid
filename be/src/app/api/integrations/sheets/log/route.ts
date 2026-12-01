import { handle, requireUser, searchParams } from '@/lib/api'
import { assertCan } from '@/lib/queries'
import { readSyncLog } from '@/lib/sheets'

export const dynamic = 'force-dynamic'

/** GET /api/integrations/sheets/log — ringkasan sync terakhir (tabel SyncLog). */
export async function GET(request: Request) {
  void (await import('@/lib/db'))
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'read')
    const limit = Math.min(Math.max(1, Number(searchParams(request.url).get('size') || 20)), 100)
    const rows = await readSyncLog(limit)
    return {
      rows: rows.map((r) => ({
        id: r.id,
        entity: r.entity,
        direction: r.direction,
        status: r.status,
        applied: r.applied,
        skipped: r.skipped,
        conflicts: r.conflicts,
        message: r.message,
        at: r.createdAt.toISOString(),
      })),
      summary: {
        total: rows.length,
        success: rows.filter((r) => r.status === 'success').length,
        partial: rows.filter((r) => r.status === 'partial').length,
        failed: rows.filter((r) => r.status === 'failed').length,
        lastAt: rows[0]?.createdAt.toISOString() || null,
      },
      note: rows.length ? null : 'Belum ada log. Jalankan export/import setelah migrasi prisma/manual/004_synclog.sql.',
    }
  })
}
