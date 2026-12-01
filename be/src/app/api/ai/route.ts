import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { isoDate, titleCase, TASK_STATUS_LABEL } from '@/lib/format'
import { buildDraft, detectIntent, logAi } from '@/lib/ai'
import type { SessionUser } from '@/lib/session'

export const dynamic = 'force-dynamic'

/**
 * Delivery Bot — assistant data MDP.
 * Respons dihitung langsung dari database (bukan mock), dengan guardrail:
 * hanya membaca data yang boleh dilihat user, tidak pernah mengubah data,
 * dan setiap jawaban menyertakan referensi + waktu data.
 */

type BotAction =
  | { type: 'approve' | 'reject'; approvalId: string; label: string }
  | { type: 'open'; href: string; label: string }
  | { type: 'ask'; question: string; label: string }

type BotReply = { answer: string; refs: { label: string; href: string }[]; suggestions: string[]; actions?: BotAction[] }

const CHIPS = [
  'Ringkasan status work order',
  'Task overdue',
  'Approval menunggu',
  'WO progres terlama',
  'Dokumen belum lengkap',
  'Draft work order',
  'Laporan harian',
]

function stamp(): string {
  return `Data per ${new Date().toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WIB.`
}

/** Halaman WO mandiri sudah dihapus: arahkan ke project dengan popup work order terbuka. */
function woLink(id: string) {
  return `/project/all?wo=${encodeURIComponent(id)}`
}

async function summary(user: SessionUser): Promise<BotReply> {
  const [statuses, wos, tasks] = await Promise.all([
    prisma.status.findMany({ orderBy: { sort: 'asc' } }),
    prisma.workOrder.findMany({ select: { id: true, statusId: true, category: true, number: true, contactDate: true } }),
    prisma.task.findMany({ select: { id: true, status: true, teamId: true, dueDate: true } }),
  ])
  const lines = statuses.map((s) => `• ${s.name}: ${wos.filter((w) => w.statusId === s.id).length} work order`)
  const teams = ['TEK', 'KOM', 'INF', 'OPS'].map((t) => `${t}: ${tasks.filter((x) => x.teamId === t && x.status !== 'done').length} task terbuka`)
  return {
    answer: `Ringkasan MDP untuk ${user.name} (${user.role}):
Total ${wos.length} work order · ${tasks.length} task.

Status work order:
${lines.join('\n')}

Task terbuka per divisi:
${teams.join(' · ')}

${stamp()}`,
    refs: [
      { label: 'Beranda → Ringkasan', href: '/beranda/ringkasan' },
      { label: 'Papan Stage', href: '/project/board' },
    ],
    suggestions: ['Task overdue', 'Approval menunggu', 'WO progres terlama'],
    actions: [
      { type: 'open', href: '/laporan/project', label: 'Laporan performa project' },
      { type: 'ask', question: 'Laporan harian', label: 'Laporan harian' },
    ],
  }
}

async function overdue(): Promise<BotReply> {
  const today = new Date()
  const tasks = await prisma.task.findMany({
    where: { status: { notIn: ['done', 'cancelled'] }, dueDate: { lt: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) } },
    include: { workOrder: { select: { id: true, number: true, project: { select: { customer: { select: { name: true } } } } } }, assignee: { select: { name: true } }, team: { select: { name: true } } },
    orderBy: { dueDate: 'asc' },
    take: 12,
  })
  const total = await prisma.task.count({ where: { status: { notIn: ['done', 'cancelled'] }, dueDate: { lt: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) } } })
  if (!tasks.length) return { answer: `Tidak ada task overdue. Semua task masih dalam tenggat.\n\n${stamp()}`, refs: [{ label: 'Task Saya', href: '/project/mywork' }], suggestions: ['Ringkasan status work order'] }
  return {
    answer: `${total} task overdue:\n\n${tasks
      .map((t) => `• ${t.number || t.id} ${t.title} — ${t.workOrder.number} (${t.team.name}), tenggat ${isoDate(t.dueDate)}, PIC ${t.assignee?.name || 'belum ditugaskan'}`)
      .join('\n')}

${stamp()}`,
    refs: tasks.slice(0, 5).map((t) => ({ label: `${t.workOrder.number} · ${t.title}`, href: woLink(t.workOrder.id) })),
    suggestions: ['Approval menunggu', 'Dokumen belum lengkap'],
    actions: [
      { type: 'open', href: '/beranda/inbox/task', label: `Buka ${total} task di Inbox` },
      { type: 'ask', question: 'WO progres terlama', label: 'Lihat WO yang menahan' },
    ],
  }
}

async function approvals(): Promise<BotReply> {
  const rows = await prisma.approval.findMany({
    where: { status: 'pending' },
    include: { requester: { select: { name: true } }, workOrder: { select: { id: true, number: true, category: true, project: { select: { customer: { select: { name: true } } } } } }, steps: { orderBy: { id: 'asc' } } },
    orderBy: { date: 'asc' },
    take: 12,
  })
  if (!rows.length) return { answer: `Tidak ada approval menunggu.\n\n${stamp()}`, refs: [{ label: 'Inbox', href: '/beranda/inbox/approval' }], suggestions: ['Ringkasan status work order'] }
  const actions: BotAction[] = rows.slice(0, 3).flatMap((a) => [
    { type: 'approve' as const, approvalId: a.id, label: `Setujui ${a.ref}` },
    { type: 'reject' as const, approvalId: a.id, label: `Tolak ${a.ref}` },
  ])
  return {
    answer: `${rows.length} approval menunggu keputusan:\n\n${rows
      .map(
        (a) =>
          `• ${a.title} — ${a.workOrder?.project.customer.name || ''} · diajukan ${a.requester?.name || '—'} (${isoDate(a.date)}), tahap berikut: ${a.steps.find((s) => s.status === 'pending')?.name || 'selesai'}`,
      )
      .join('\n')}

Setujui langsung dari sini (hanya tercatat atas nama Anda), atau buka Inbox untuk detail lengkap.

${stamp()}`,
    refs: rows.slice(0, 6).map((a) => ({ label: a.ref, href: a.workOrder ? woLink(a.workOrder.id) : '/beranda/inbox/approval' })),
    suggestions: ['WO progres terlama', 'Task overdue'],
    actions,
  }
}

async function aging(): Promise<BotReply> {
  const rows = await prisma.workOrder.findMany({
    where: { statusId: 'progress' },
    include: { project: { select: { id: true, customer: { select: { name: true } } } }, tasks: { select: { teamId: true, status: true, title: true } } },
    orderBy: { contactDate: 'asc' },
    take: 10,
  })
  const today = new Date()
  return {
    answer: `Work order PROGRESS terlama:\n\n${rows
      .map((w) => {
        const days = Math.round((today.getTime() - w.contactDate.getTime()) / 86400000)
        const open = w.tasks.filter((t) => t.status !== 'done')
        const teams = [...new Set(open.map((t) => t.teamId))]
        return `• ${w.number} — ${w.project.customer.name} · ${w.category} · ${days} hari sejak order${teams.length ? ` · menahan: ${teams.join('/')}` : ' · belum ada task divisi'}`
      })
      .join('\n')}

${stamp()}`,
    refs: rows.slice(0, 5).map((w) => ({ label: w.number, href: woLink(w.id) })),
    suggestions: ['Dokumen belum lengkap', 'Ringkasan status work order'],
    actions: [
      { type: 'open', href: '/project/board', label: 'Lihat di Papan Stage' },
      { type: 'open', href: '/beranda/inbox/task', label: 'Buka task terkait' },
    ],
  }
}

async function missingDocs(): Promise<BotReply> {
  const projects = await prisma.project.findMany({
    include: { customer: { select: { name: true } }, documents: { select: { type: true } } },
    orderBy: { code: 'asc' },
  })
  const incomplete = projects
    .map((p) => {
      const types = new Set(p.documents.map((d) => d.type))
      const missing = ['QUO', 'PO', 'MSA', 'FAB'].filter((t) => !types.has(t))
      return { p, missing }
    })
    .filter((x) => x.missing.length)
    .slice(0, 15)
  return {
    answer: `${incomplete.length ? incomplete.length : 0} project belum lengkap dokumennya (QUO/PO/MSA/FAB):\n\n${incomplete
      .map((x) => `• ${x.p.code} ${x.p.customer.name} — belum: ${x.missing.join(', ')}`)
      .join('\n') || 'Semua dokumen lengkap.'}

${stamp()}`,
    refs: [{ label: 'Dokumen', href: '/database/documents' }],
    suggestions: ['WO progres terlama', 'Ringkasan status work order'],
    actions: [
      { type: 'open', href: '/beranda/inbox/dokumen', label: 'Buka daftar di Inbox' },
      { type: 'open', href: '/laporan/document', label: 'Laporan kelengkapan dokumen' },
    ],
  }
}

async function draftWorkOrder(user: SessionUser): Promise<BotReply> {
  const wo = await prisma.workOrder.findFirst({
    where: { statusId: 'progress' },
    include: { project: { select: { customer: { select: { name: true } }, site: true } }, service: { select: { sid: true, serviceName: true, capacity: true, vlan: true } } },
    orderBy: { contactDate: 'asc' },
  })
  if (!wo) return { answer: `Tidak ada WO PROGRESS untuk dijadikan contoh draf.\n\n${stamp()}`, refs: [], suggestions: ['Ringkasan status work order'] }
  return {
    answer: `Draf Work Order (AI-assisted, belum disimpan):

No. WO: ${wo.number}
Pelanggan: ${wo.project.customer.name}
Site: ${wo.project.site}
Layanan: ${wo.service?.serviceName || wo.serviceName}${wo.capacity ? ` · ${wo.capacity}` : ''}${wo.service?.sid ? ` (SID ${wo.service.sid})` : ''}
Kategori: ${titleCase(wo.category)}
PIC: ${wo.picName || '—'} ${wo.phone ? `· ${wo.phone}` : ''}
Alamat instalasi: ${wo.installationAddress || '—'}
VLAN: ${wo.service?.vlan || '—'}

Langkah berikut yang disarankan:
1. Lengkapi task divisi TEK/KOM/INF/OPS jika belum ada.
2. Pastikan dokumen QUO/PO/MSA/FAB tersedia.
3. Ubah status PROGRESS → DONE setelah aktivasi & test selesai.

${stamp()}`,
    refs: [{ label: wo.number, href: woLink(wo.id) }],
    suggestions: ['Buat task divisi', 'Dokumen belum lengkap'],
  }
}

async function dailyReport(user: SessionUser): Promise<BotReply> {
  const today = new Date()
  const startOfDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const [doneToday, openedToday, overdue, pending, doneTotal, progressCount] = await Promise.all([
    prisma.workOrder.count({ where: { statusId: 'done', updatedAt: { gte: startOfDay } } }),
    prisma.workOrder.count({ where: { contactDate: { gte: startOfDay } } }),
    prisma.task.count({ where: { status: { notIn: ['done', 'cancelled'] }, dueDate: { lt: startOfDay } } }),
    prisma.approval.count({ where: { status: 'pending' } }),
    prisma.workOrder.count({ where: { statusId: 'done' } }),
    prisma.workOrder.count({ where: { statusId: 'progress' } }),
  ])
  const progressWo = await prisma.workOrder.findMany({ where: { statusId: 'progress' }, include: { project: { select: { customer: { select: { name: true } } } } }, take: 8, orderBy: { contactDate: 'asc' } })
  return {
    answer: `Laporan Harian MDP — ${isoDate(today)} (${user.name})

• Work order masuk hari ini: ${openedToday}
• Work order selesai total: ${doneTotal} (diperbarui hari ini: ${doneToday})
• Work order masih PROGRESS: ${progressCount}
• Task overdue: ${overdue}
• Approval menunggu: ${pending}

Work order PROGRESS teratas:
${progressWo.map((w) => `• ${w.number} — ${w.project.customer.name}`).join('\n') || '• tidak ada'}

Catatan: ini draf laporan untuk diperiksa, bukan laporan resmi.

${stamp()}`,
    refs: [{ label: 'Laporan delivery', href: '/laporan/delivery' }],
    suggestions: ['Task overdue', 'Approval menunggu'],
  }
}

async function answer(question: string, user: SessionUser): Promise<BotReply> {
  const q = question.toLowerCase()
  if (/overdue|terlambat|telat/.test(q)) return overdue()
  if (/approv|persetujuan|approval/.test(q)) return approvals()
  if (/dokumen|lengkap|quo|msa|po\b|fab/.test(q)) return missingDocs()
  if (/draft|buat.*wo|work order baru|draf/.test(q)) return draftWorkOrder(user)
  if (/laporan|report|harian/.test(q)) return dailyReport(user)
  if (/terlama|aging|lama|menahan/.test(q)) return aging()
  if (/status|ringkas|summary|progres|progress/.test(q)) return summary(user)
  // fallback: try match a WO number
  const match = /WO\/[0-9]+\/[0-9]+\/[IVX]+\/[0-9]+/i.exec(question)
  if (match) {
    const wo = await prisma.workOrder.findFirst({
      where: { number: { contains: match[0] } },
      include: { status: true, project: { select: { customer: { select: { name: true } }, code: true } }, tasks: { select: { status: true, teamId: true } }, documents: { select: { type: true } } },
    })
    if (wo) {
      return {
        answer: `${wo.number}
Status: ${wo.status.name} · Kategori: ${titleCase(wo.category)}
Pelanggan: ${wo.project.customer.name} · ${wo.project.code}
Layanan: ${wo.serviceName}${wo.capacity ? ` · ${wo.capacity}` : ''}
Task: ${wo.tasks.filter((t) => t.status === 'done').length}/${wo.tasks.length} selesai (divisi ${[...new Set(wo.tasks.map((t) => t.teamId))].join(', ') || '—'})
Dokumen: ${wo.documents.map((d) => d.type).join(', ') || 'belum ada'}
${stamp()}`,
        refs: [{ label: wo.number, href: woLink(wo.id) }],
        suggestions: ['Dokumen belum lengkap', 'Task overdue'],
      }
    }
  }
  return {
    answer: `Saya dapat membantu dengan pertanyaan seperti:
• "Ringkasan status work order"
• "Task overdue"
• "Approval menunggu"
• "WO progres terlama"
• "Dokumen belum lengkap"
• "Draft work order"

Saya hanya membaca data yang boleh Anda lihat dan tidak dapat mengubah data atau menyetujui approval.

${stamp()}`,
    refs: [],
    suggestions: CHIPS,
  }
}

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    return {
      enabled: true,
      guardrails: [
        'Membaca data sesuai role & scope pengguna.',
        'Aksi tulis hanya berupa draf — wajib dikonfirmasi lewat POST /api/ai/apply.',
        'Tidak menyetujui atau menghapus data.',
        'Setiap jawaban menyertakan referensi data & waktu.',
        'Tanpa LLM eksternal: pemahaman berbasis heuristik, tanpa API key.',
      ],
      chips: CHIPS,
      user: { name: user.name, role: user.role },
    }
  })
}

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const body = (await request.json().catch(() => ({}))) as { question?: string }
    if (!body.question?.trim()) throw new HttpError(400, 'Pertanyaan wajib diisi')
    const question = body.question.trim()
    const reply = await answer(question, user)
    void TASK_STATUS_LABEL

    // Item 26–28: intent + draf tulis (belum disimpan) + jejak AiLog untuk setiap panggilan.
    const intent = detectIntent(question)
    const draft = await buildDraft(intent, question, user)
    await logAi(user.id, question, intent, { intent, readOnly: !draft, draftKind: draft?.kind || null })
    return { ...reply, question, intent, ...(draft ? { draft } : {}) }
  })
}
