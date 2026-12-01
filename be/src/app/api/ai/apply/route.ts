import { HttpError, handle, requireUser } from '@/lib/api'
import { aiApplySchema, applyDraft, logAi } from '@/lib/ai'
import { zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

/**
 * POST /api/ai/apply — simpan draf yang sudah dikonfirmasi pengguna (item 27).
 * Body: { draft: { kind: 'task' | 'work_order', data: {...} }, question? }
 * Validasi zod + guard permission diulang di server; hasil dicatat ke Activity + AiLog.
 */
/** POST /api/ai/apply — simpan draf yang sudah dikonfirmasi pengguna (item 27). */
export async function POST(request: Request) {
  void (await import('@/lib/db'))
  return handle(async () => {
    const user = await requireUser(request)
    const parsed = aiApplySchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) throw new HttpError(400, 'Draf belum lengkap', zodErrors(parsed.error))
    const input = parsed.data

    let outcome: Awaited<ReturnType<typeof applyDraft>>
    try {
      outcome = await applyDraft(user, input)
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw new HttpError(400, error instanceof Error ? error.message : 'Draf tidak dapat disimpan')
    }

    await logAi(user.id, input.question || `apply:${input.draft.kind}`, null, { applied: input.draft.kind }, outcome.changedIds)
    return { ok: true, ...outcome.result, changedIds: outcome.changedIds }
  })
}
