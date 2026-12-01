import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity } from '@/lib/queries'
import { assetCreateSchema, assetMoveSchema, assetStatusSchema, zodErrors } from '@/lib/validators'
import { titleCase } from '@/lib/format'

export const dynamic = 'force-dynamic'

/** Create a new asset (register). */
export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Assets', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = assetCreateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data aset belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    if (input.serial) {
      const dup = await prisma.asset.findFirst({ where: { serial: input.serial } })
      if (dup) throw new HttpError(400, 'Nomor seri sudah terdaftar', { serial: 'Nomor seri sudah dipakai' })
    }
    const count = await prisma.asset.count()
    const asset = await prisma.asset.create({
      data: {
        id: `A${Date.now().toString(36)}`,
        code: `AST-${String(count + 1).padStart(4, '0')}`,
        name: input.name,
        category: input.category,
        brand: input.brand || null,
        model: input.model || null,
        serial: input.serial || null,
        branchId: input.branchId || user.branchId,
        location: input.location || 'Gudang',
        condition: 'Good',
        status: 'available',
        value: input.value ?? null,
        acquiredAt: new Date(),
      },
    })
    await logActivity(user.id, null, 'ASSET', `Mendaftarkan aset ${asset.code} — ${asset.name}`)
    return { id: asset.id, code: asset.code }
  })
}

/** Move an asset to another branch (records movement history), or change its status. */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Assets', 'update')
    const body = (await request.json().catch(() => ({}))) as { id?: string; action?: string } & Record<string, unknown>
    if (!body.id) throw new HttpError(400, 'ID aset wajib diisi')
    if (body.action) {
      const asset = await prisma.asset.findUnique({ where: { id: body.id } })
      if (!asset) throw new HttpError(404, 'Aset tidak ditemukan')
      const parsed = assetStatusSchema.safeParse(body)
      if (!parsed.success) throw new HttpError(400, 'Status aset tidak valid', zodErrors(parsed.error))
      await prisma.asset.update({ where: { id: asset.id }, data: { status: parsed.data.action } })
      await prisma.assetAssignment.create({
        data: {
          id: `AS${Date.now().toString(36)}`,
          assetId: asset.id,
          note: parsed.data.note || `Status menjadi ${titleCase(parsed.data.action)}`,
          status: parsed.data.action,
          date: new Date(),
        },
      })
      await logActivity(user.id, null, 'ASSET', `Mengubah status aset ${asset.code} menjadi ${titleCase(parsed.data.action)}`)
      return { ok: true, status: parsed.data.action }
    }
    const parsed = assetMoveSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data pemindahan tidak valid', zodErrors(parsed.error))
    const asset = await prisma.asset.findUnique({ where: { id: body.id } })
    if (!asset) throw new HttpError(404, 'Aset tidak ditemukan')
    if (asset.branchId === parsed.data.branchId) throw new HttpError(400, 'Branch tujuan sama dengan branch saat ini')
    await prisma.asset.update({ where: { id: asset.id }, data: { branchId: parsed.data.branchId } })
    await prisma.assetAssignment.create({
      data: { id: `AS${Date.now().toString(36)}`, assetId: asset.id, note: parsed.data.note, status: 'moved', date: new Date() },
    })
    await logActivity(user.id, null, 'ASSET', `Memindahkan aset ${asset.code} ke ${parsed.data.branchId}`)
    return { ok: true }
  })
}
