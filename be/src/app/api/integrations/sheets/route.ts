import { z } from 'zod'
import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { zodErrors } from '@/lib/validators'
import { writeSyncLog } from '@/lib/sheets'

export const dynamic = 'force-dynamic'

const SPREADSHEET_ID_KEY = 'spreadsheetId'

const configSchema = z.object({
  spreadsheetId: z
    .string()
    .trim()
    .max(200)
    .regex(/^[A-Za-z0-9_-]*$/, 'Spreadsheet ID hanya boleh huruf, angka, _ dan -')
    .optional(),
})

/** GET /api/integrations/sheets — konfigurasi integrasi (Spreadsheet ID). */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'read')
    const row = await prisma.setting.findUnique({ where: { key: SPREADSHEET_ID_KEY } })
    return {
      spreadsheetId: row?.value || null,
      authenticated: false,
      status: row?.value ? 'id-tersimpan-belum-diverifikasi' : 'belum-dikonfigurasi',
      note: 'ID disimpan saja: integrasi BELUM diautentikasi ke Google (tidak ada OAuth/API key di server).',
    }
  })
}

/**
 * PATCH /api/integrations/sheets — simpan Spreadsheet ID.
 * TANPA validasi ke Google (belum diautentikasi); Apps Script memakai ID ini untuk menulis sheet.
 */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Settings', 'update')
    const parsed = configSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) throw new HttpError(400, 'Konfigurasi sheet tidak valid', zodErrors(parsed.error))
    const spreadsheetId = parsed.data.spreadsheetId ?? ''

    await prisma.setting.upsert({ where: { key: SPREADSHEET_ID_KEY }, update: { value: spreadsheetId }, create: { key: SPREADSHEET_ID_KEY, value: spreadsheetId } })
    await logActivity(user.id, null, 'SETTINGS', `Mengatur Spreadsheet ID (${spreadsheetId ? 'diisi' : 'dikosongkan'}) — belum diautentikasi ke Google`)
    await writeSyncLog({ entity: 'config', direction: 'config', status: 'success', message: `Spreadsheet ID ${spreadsheetId ? 'diperbarui' : 'dikosongkan'} (belum diautentikasi)`, userId: user.id })

    return { ok: true, spreadsheetId: spreadsheetId || null, authenticated: false, note: 'Tersimpan. Integrasi belum diautentikasi ke Google — verifikasi manual lewat Apps Script.' }
  })
}
