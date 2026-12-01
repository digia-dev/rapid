import { z } from 'zod'
import { prisma } from '@/lib/db'
import { assertCan, logActivity } from '@/lib/queries'
import { parseInputDate, nextWorkOrderNumber, titleCase } from '@/lib/format'
import { shortId, tolerateMissingWrite, withNewModel } from '@/lib/safe'
import type { SessionUser } from '@/lib/session'

/**
 * Item 26–28 — Asisten AI tanpa LLM eksternal.
 * Heuristik tetap seperti sebelumnya, tetapi kini:
 *  - setiap panggilan dicatat ke `AiLog` (question, intent, tools),
 *  - permintaan tulis hanya menghasilkan *draft* (belum disimpan),
 *  - penyimpanan dilakukan lewat `POST /api/ai/apply` setelah pengguna mengonfirmasi.
 */

export type AiIntent = 'task-overdue' | 'approval' | 'document' | 'wo-aging' | 'report' | 'summary' | 'wo-lookup' | 'wo-draft' | 'task-draft' | 'help'

export type DraftTask = {
  workOrderId: string
  workOrderNumber: string
  teamId: string
  title: string
  priority: 'Critical' | 'High' | 'Medium' | 'Low'
  dueDate: string | null
}

export type AiDraft =
  | {
      kind: 'task'
      summary: string
      data: DraftTask
      suggestions: string[]
    }
  | {
      kind: 'work_order'
      summary: string
      data: { customerId: string; customerName: string; site: string; category: string; serviceName: string; sid: string | null; sourceWorkOrder: string | null }
      suggestions: string[]
    }

const TEAM_ALIASES: Record<string, string> = {
  tek: 'TEK',
  teknik: 'TEK',
  kom: 'KOM',
  komersial: 'KOM',
  inf: 'INF',
  infrastruktur: 'INF',
  ops: 'OPS',
  operasional: 'OPS',
  gen: 'GEN',
  umum: 'GEN',
}

/** Deteksi maksud pertanyaan dengan urutan yang sama seperti bot sebelumnya (kompatibel). */
export function detectIntent(question: string): AiIntent {
  const q = question.toLowerCase()
  if (/buat\s+(task|tugas)|tambahkan\s+(task|tugas)|task\s+baru|tugas\s+baru/.test(q)) return 'task-draft'
  if (/overdue|terlambat|telat/.test(q)) return 'task-overdue'
  if (/approv|persetujuan/.test(q)) return 'approval'
  if (/dokumen|lengkap|quo|msa|\bpo\b|fab/.test(q)) return 'document'
  if (/draft|draf|buat.*wo|work order baru/.test(q)) return 'wo-draft'
  if (/laporan|report|harian/.test(q)) return 'report'
  if (/terlama|aging|\blama\b|menahan/.test(q)) return 'wo-aging'
  if (/status|ringkas|summary|progres|progress/.test(q)) return 'summary'
  if (/WO\/[0-9]+\/[0-9]+\/[IVX]+\/[0-9]+/i.test(question)) return 'wo-lookup'
  return 'help'
}

export async function logAi(userId: string, question: string, intent: AiIntent | null, tools: unknown, changedIds: string[] = []) {
  await tolerateMissingWrite(() =>
    withNewModel('aiLog', (delegate) =>
      delegate.create({
        data: {
          id: shortId('AI'),
          userId,
          question,
          intent,
          toolsJson: tools ? JSON.stringify(tools) : null,
          changedIds: changedIds.length ? JSON.stringify(changedIds) : null,
        },
      }),
    ),
  )
}

/** Draf task: work order + divisi + judul diambil dari kalimat pengguna bila disebut. */
export async function buildTaskDraft(question: string, user: SessionUser): Promise<AiDraft | null> {
  const teamMatch = /\b(tek|teknik|kom|komersial|inf|infrastruktur|ops|operasional|gen|umum)\b/i.exec(question)
  const teamId = teamMatch ? TEAM_ALIASES[teamMatch[1].toLowerCase()] || 'TEK' : 'TEK'

  const woNumber = /WO\/[0-9]+\/[0-9]+\/[IVX]+\/[0-9]+/i.exec(question)?.[0]
  const wo = woNumber
    ? await prisma.workOrder.findFirst({ where: { number: { contains: woNumber } } })
    : await prisma.workOrder.findFirst({
        where: { statusId: 'progress', ...(user.role === 'Staff' ? { tasks: { some: { assigneeId: user.id } } } : {}) },
        orderBy: { contactDate: 'asc' },
      })
  if (!wo) return null

  const cleaned = question
    .replace(/wo\/[0-9]+\/[0-9]+\/[IVX]+\/[0-9]+/gi, '')
    .replace(/\bbuat(kan)?\s+(task|tugas)\b/i, '')
    .replace(/\btambahkan\s+(task|tugas)\b/i, '')
    .replace(/\b(task|tugas)\s+baru\b/i, '')
    .replace(/\b(untuk|di|pada)\s+(divisi\s+)?\b(tek|teknik|kom|komersial|inf|infrastruktur|ops|operasional|gen|umum)\b/gi, '')
    .replace(/\bdivisi\s+\w+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const title = (cleaned || `Tindak lanjut ${teamId} untuk ${wo.number}`).slice(0, 120)
  const priority = /urgent|kritis|critical|segera/i.test(question) ? 'Critical' : /tinggi|high/i.test(question) ? 'High' : 'Medium'

  return {
    kind: 'task',
    summary: `Draf task belum disimpan — konfirmasi untuk menambahkan.`,
    data: { workOrderId: wo.id, workOrderNumber: wo.number, teamId, title, priority, dueDate: null },
    suggestions: ['Buat task divisi KOM untuk WO yang sama', 'Ringkasan status work order'],
  }
}

/** Draf work order: hanya header, karena WO baru wajib lewat form lengkap (customer + site). */
export async function buildWorkOrderDraft(question: string): Promise<AiDraft | null> {
  const wo = await prisma.workOrder.findFirst({
    where: { statusId: 'progress' },
    include: { project: { select: { customer: { select: { id: true, name: true } }, site: true } }, service: { select: { sid: true } } },
    orderBy: { contactDate: 'asc' },
  })
  if (!wo) return null
  return {
    kind: 'work_order',
    summary: 'Draf work order (header) — belum disimpan.',
    data: {
      customerId: wo.project.customer.id,
      customerName: wo.project.customer.name,
      site: wo.project.site,
      category: wo.category,
      serviceName: wo.serviceName,
      sid: wo.service?.sid || null,
      sourceWorkOrder: wo.number,
    },
    suggestions: ['Buat task divisi TEK', 'Ringkasan status work order'],
  }
}

/** Buat draf dari intent penulisan. `null` untuk intent baca-saja. */
export async function buildDraft(intent: AiIntent, question: string, user: SessionUser): Promise<AiDraft | null> {
  if (intent === 'task-draft') return buildTaskDraft(question, user)
  if (intent === 'wo-draft') return buildWorkOrderDraft(question)
  return null
}

export const aiApplySchema = z.object({
  draft: z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('task'),
      data: z.object({
        workOrderId: z.string().min(1, 'Work order wajib dipilih'),
        teamId: z.string().min(1, 'Divisi wajib dipilih'),
        title: z.string().trim().min(3, 'Judul task minimal 3 karakter'),
        priority: z.enum(['Critical', 'High', 'Medium', 'Low']).default('Medium'),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      }),
    }),
    z.object({
      kind: z.literal('work_order'),
      data: z.object({
        customerId: z.string().min(1),
        site: z.string().trim().min(1, 'Site wajib diisi'),
        category: z.string().trim().min(1, 'Kategori wajib diisi'),
        serviceName: z.string().trim().min(1, 'Nama layanan wajib diisi'),
        sid: z.string().optional().nullable(),
      }),
    }),
  ]),
  question: z.string().trim().optional(),
})

export type AiApplyInput = z.infer<typeof aiApplySchema>

/** Terapkan draf yang sudah dikonfirmasi. Validasi tetap diulang di server. */
export async function applyDraft(user: SessionUser, input: AiApplyInput): Promise<{ changedIds: string[]; result: Record<string, unknown> }> {
  if (input.draft.kind === 'task') {
    assertCan(user, 'Task', 'create')
    const draft = input.draft.data
    const wo = await prisma.workOrder.findUnique({ where: { id: draft.workOrderId } })
    if (!wo) throw new Error('Work order tidak ditemukan')
    const team = await prisma.team.findUnique({ where: { id: draft.teamId } })
    if (!team) throw new Error('Divisi tidak ditemukan')
    const created = await prisma.task.create({
      data: {
        id: `T${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`,
        workOrderId: wo.id,
        projectId: wo.projectId,
        teamId: team.id,
        title: draft.title,
        description: 'Task dibuat dari draf Asisten AI setelah dikonfirmasi pengguna.',
        assigneeId: null,
        creatorId: user.id,
        status: 'todo',
        priority: draft.priority,
        contactDate: new Date(),
        dueDate: draft.dueDate ? parseInputDate(draft.dueDate) : new Date(Date.now() + 3 * 86400000),
      },
    })
    await logActivity(user.id, wo.projectId, 'AI', `AI (dikonfirmasi) menambahkan task ${team.name}: ${created.title} (${wo.number})`)
    return { changedIds: [created.id], result: { kind: 'task', id: created.id, workOrderId: wo.id, workOrderNumber: wo.number, teamId: team.id } }
  }

  assertCan(user, 'Work Order', 'create')
  const draft = input.draft.data
  const customer = await prisma.customer.findUnique({ where: { id: draft.customerId } })
  if (!customer) throw new Error('Pelanggan tidak ditemukan')
  const service = draft.sid ? await prisma.projectService.findUnique({ where: { sid: draft.sid } }) : null
  const contactDate = new Date()

  // Sama dengan work-orders/create: project = kontainer aktivitas per customer + site.
  let project = await prisma.project.findFirst({ where: { customerId: customer.id, site: draft.site } })
  if (!project) {
    const count = await prisma.project.count()
    project = await prisma.project.create({
      data: {
        id: `P${String(count + 1).padStart(4, '0')}`,
        code: `PRJ-2026-${String(count + 1).padStart(3, '0')}`,
        name: `${customer.name} — ${draft.site}`,
        customerId: customer.id,
        site: draft.site,
        branchId: customer.branchId,
        managerId: user.id,
        status: 'aktif',
        startDate: contactDate,
        description: `Kegiatan layanan untuk ${customer.name} pada site ${draft.site}.`,
      },
    })
  }

  const created = await prisma.workOrder.create({
    data: {
      id: `W${Date.now().toString(36)}`,
      number: await nextWorkOrderNumber(contactDate, customer.branchId || '3174'),
      projectId: project.id,
      serviceId: service?.id || null,
      branchId: customer.branchId,
      creatorId: user.id,
      contactDate,
      category: draft.category,
      serviceName: draft.serviceName,
      serviceType: service?.serviceId || null,
      statusId: 'draft',
      notes: 'Dibuat dari draf Asisten AI setelah dikonfirmasi pengguna.',
      textJson: JSON.stringify({ source: 'ai', createdBy: user.name }),
    },
  })
  await logActivity(user.id, project.id, 'AI', `AI (dikonfirmasi) membuat draf work order ${created.number} (${titleCase(draft.category)})`)
  return { changedIds: [created.id], result: { kind: 'work_order', id: created.id, number: created.number, projectId: project.id, projectCode: project.code } }
}
