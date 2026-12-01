import { prisma } from '@/lib/db'
import { shortId, tolerateMissing, tolerateMissingWrite, withNewModel } from '@/lib/safe'

/**
 * Notifikasi senyawa (item 15) — bukan sekadar "daftar approval pending".
 * `userId` kosong = notifikasi lintas user (mis. keputusan approval ke seluruh approver).
 */
export const NOTIFICATION_KINDS = [
  'approval-requested',
  'approval-decided',
  'task-overdue',
  'doc-missing',
  'wo-done',
  'sync-failed',
] as const

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

export type NotificationInput = {
  kind: NotificationKind | string
  title: string
  body?: string | null
  userId?: string | null
  refType?: string | null
  refId?: string | null
}

/** Catat notifikasi. Kegagalan (tabel belum dimigrasi) tidak boleh menggagalkan request utama. */
export async function createNotification(input: NotificationInput): Promise<void> {
  await tolerateMissingWrite(() =>
    withNewModel('notification', (delegate) =>
      delegate.create({
        data: {
          id: shortId('N'),
          kind: input.kind,
          title: input.title,
          body: input.body || null,
          userId: input.userId || null,
          refType: input.refType || null,
          refId: input.refId || null,
        },
      }),
    ),
  )
}

/** Notifikasi yang terlihat oleh user: miliknya sendiri + broadcast lintas user. */
export function notificationWhere(userId: string) {
  return { OR: [{ userId }, { userId: null }] }
}

/**
 * Task overdue → notifikasi, dipicu saat daftar task dibaca (tanpa cron, tanpa biaya).
 * Idempoten: id notifikasi diturunkan dari id task sehingga aman dipanggil berulang.
 */
export async function syncOverdueNotifications(userId: string): Promise<void> {
  const today = new Date()
  const startOfDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const tasks = await tolerateMissing(
    () =>
      prisma.task.findMany({
        where: { assigneeId: userId, status: { notIn: ['done', 'cancelled'] }, dueDate: { lt: startOfDay } },
        select: { id: true, title: true, dueDate: true, workOrder: { select: { number: true } } },
        take: 20,
      }),
    [],
  )
  for (const task of tasks) {
    const due = task.dueDate ? task.dueDate.toISOString().slice(0, 10) : '—'
    await tolerateMissingWrite(() =>
      withNewModel('notification', (delegate) =>
        delegate.upsert({
          where: { id: `Noverdue${task.id}` },
          update: { title: `Task overdue: ${task.title}` },
          create: {
            id: `Noverdue${task.id}`,
            userId,
            kind: 'task-overdue',
            title: `Task overdue: ${task.title}`,
            body: `${task.workOrder.number} · tenggat ${due}`,
            refType: 'task',
            refId: task.id,
          },
        }),
      ),
    )
  }
}
