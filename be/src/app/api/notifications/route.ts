import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { NOTIFICATION_KINDS, notificationWhere } from '@/lib/notify'
import { tolerateMissing, withNewModel } from '@/lib/safe'
import { isoDate } from '@/lib/format'

export const dynamic = 'force-dynamic'

const readSchema = z.object({
  /** Kirimkan `id` untuk menandai satu notifikasi; tanpa `id` semua notifikasi user ditandai. */
  id: z.string().trim().min(1).optional(),
  read: z.boolean().optional(),
})

type NotificationRow = {
  id: string
  kind: string
  title: string
  body: string | null
  refType: string | null
  refId: string | null
  read: boolean
  createdAt: Date
  userId: string | null
}

type NotificationDelegate = Prisma.NotificationDelegate

/** Akses model notifikasi lewat hydrator (lihat `withNewModel` di lib/safe). */
const notification = <T>(run: (delegate: NotificationDelegate) => Promise<T>) => withNewModel<T, NotificationDelegate>('notification', run)

/** GET /api/notifications?unread=1&kind=&size= — notifikasi user + broadcast + jumlah belum dibaca. */
export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const params = searchParams(request.url)
    const kind = params.get('kind') || ''
    const unreadOnly = params.get('unread') === '1'
    const size = Math.min(Math.max(1, Number(params.get('size') || 50)), 200)

    const rows = await tolerateMissing<NotificationRow[]>(async () => {
      const result = await notification((delegate) =>
        delegate.findMany({
          where: {
            ...notificationWhere(user.id),
            ...(kind ? { kind } : {}),
            ...(unreadOnly ? { read: false } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: size,
        }),
      )
      return result as NotificationRow[]
    }, [])
    const unread = await tolerateMissing(async () => notification((delegate) => delegate.count({ where: { ...notificationWhere(user.id), read: false } })), 0)
    return {
      rows: rows.map((n) => ({
        id: n.id,
        kind: n.kind,
        title: n.title,
        body: n.body,
        refType: n.refType,
        refId: n.refId,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
        date: isoDate(n.createdAt),
        owner: n.userId === null ? 'broadcast' : 'personal',
      })),
      unread,
      kinds: NOTIFICATION_KINDS,
    }
  })
}

/** PATCH /api/notifications — tandai dibaca (satu id atau semua). */
export async function PATCH(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const parsed = readSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) throw new HttpError(400, 'Data notifikasi tidak valid')
    const { id, read = true } = parsed.data

    const updated = await tolerateMissing(
      async () => {
        if (id) {
          const target = (await notification((delegate) => delegate.findUnique({ where: { id } }))) as NotificationRow | null
          if (!target) throw new HttpError(404, 'Notifikasi tidak ditemukan')
          if (target.userId !== null && target.userId !== user.id) throw new HttpError(403, 'Notifikasi milik pengguna lain')
          await notification((delegate) => delegate.update({ where: { id }, data: { read } }))
          return { updated: 1, read }
        }
        const result = (await notification((delegate) => delegate.updateMany({ where: { ...notificationWhere(user.id), read: !read }, data: { read } }))) as { count: number }
        return { updated: result.count, read }
      },
      { updated: 0, read },
    )
    return { ok: true, ...updated }
  })
}
