import { prisma } from '@/lib/db'
import { isoDate, titleCase } from '@/lib/format'

export type ReportData = {
  kpi: { label: string; value: string | number; hint: string }[]
  table: { headers: string[]; rows: (string | number)[][] }
  extra?: { title: string; rows: [string, string | number][] }[]
}

/** Builder data laporan (dipakai GET /api/reports dan GET /api/reports/export). */
export async function buildReport(type: string): Promise<ReportData> {
  if (type === 'delivery') {
    const [projects, workOrders] = await Promise.all([
      prisma.project.findMany({ include: { customer: { select: { name: true } }, workOrders: { select: { id: true } } } }),
      prisma.workOrder.findMany({ include: { status: true } }),
    ])
    const done = workOrders.filter((w) => w.statusId === 'done').length
    return {
      kpi: [
        { label: 'Work Order', value: workOrders.length, hint: 'total' },
        { label: 'DONE', value: done, hint: `${workOrders.length ? Math.round((done / workOrders.length) * 100) : 0}% completion` },
        { label: 'PROGRESS', value: workOrders.filter((w) => w.statusId === 'progress').length, hint: 'sedang dikerjakan' },
        { label: 'Project Selesai', value: projects.filter((p) => p.status === 'selesai').length, hint: 'semua WO DONE' },
      ],
      table: {
        headers: ['Project', 'Pelanggan', 'Status', 'Progress', 'Work Order', 'Target'],
        rows: projects.slice(0, 200).map((p) => [p.code, p.customer.name, titleCase(p.status), `${p.progress}%`, p.workOrders?.length ?? '', isoDate(p.dueDate) || '—']),
      },
    }
  }

  if (type === 'task') {
    const tasks = await prisma.task.findMany({ include: { team: true, assignee: { select: { name: true } }, workOrder: { select: { number: true } } } })
    return {
      kpi: [
        { label: 'Total Task', value: tasks.length, hint: 'semua divisi' },
        { label: 'Done', value: tasks.filter((t) => t.status === 'done').length, hint: 'selesai' },
        { label: 'Progress', value: tasks.filter((t) => t.status === 'progress').length, hint: 'dikerjakan' },
        { label: 'To Do', value: tasks.filter((t) => t.status === 'todo').length, hint: 'belum mulai' },
      ],
      extra: ['TEK', 'KOM', 'INF', 'OPS'].map((id) => ({
        title: `Divisi ${id} — ${teamName(id)}`,
        rows: [
          ['Total task', tasks.filter((t) => t.teamId === id).length],
          ['Selesai', tasks.filter((t) => t.teamId === id && t.status === 'done').length],
          ['In progress', tasks.filter((t) => t.teamId === id && t.status === 'progress').length],
        ] as [string, string | number][],
      })),
      table: {
        headers: ['No.', 'Task', 'Work Order', 'Divisi', 'PIC', 'Status'],
        rows: tasks.map((t) => [t.number || t.id, t.title, t.workOrder.number, t.teamId, t.assignee?.name || '—', titleCase(t.status)]),
      },
    }
  }

  if (type === 'approval') {
    const approvals = await prisma.approval.findMany({ include: { requester: { select: { name: true } }, workOrder: { select: { number: true } } } })
    return {
      kpi: [
        { label: 'Total', value: approvals.length, hint: 'permintaan' },
        { label: 'Pending', value: approvals.filter((a) => a.status === 'pending').length, hint: 'menunggu' },
        { label: 'Approved', value: approvals.filter((a) => a.status === 'approved').length, hint: 'disetujui' },
        { label: 'Rejected', value: approvals.filter((a) => a.status === 'rejected').length, hint: 'ditolak' },
      ],
      table: {
        headers: ['ID', 'Subject', 'Work Order', 'Requester', 'Tanggal', 'Status'],
        rows: approvals.map((a) => [a.id, a.title, a.workOrder?.number || a.ref, a.requester?.name || '—', isoDate(a.date) || '—', a.status]),
      },
    }
  }

  if (type === 'customer') {
    const customers = await prisma.customer.findMany({ include: { projects: true, projectServices: true } })
    return {
      kpi: [
        { label: 'Customer', value: customers.length, hint: 'terdaftar' },
        { label: 'Aktif', value: customers.filter((c) => c.status === 'Active').length, hint: 'status Active' },
        { label: 'Layanan (SID)', value: customers.reduce((n, c) => n + c.projectServices.length, 0), hint: 'total layanan' },
        { label: 'Project', value: customers.reduce((n, c) => n + c.projects.length, 0), hint: 'total project' },
      ],
      table: {
        headers: ['Customer ID', 'Nama', 'Alias', 'Status', 'Project', 'Layanan', 'Layanan aktif'],
        rows: customers.map((c) => [c.customerId, c.name, c.alias || '—', c.status, c.projects.length, c.projectServices.length, c.projectServices.filter((s) => s.status === 'Active').length]),
      },
    }
  }

  if (type === 'document') {
    const docs = await prisma.document.findMany({ include: { project: { include: { customer: { select: { name: true } } } }, workOrder: { select: { number: true } } } })
    return {
      kpi: ['QUO', 'PO', 'MSA', 'FAB'].map((t) => ({ label: t, value: docs.filter((d) => d.type === t).length, hint: titleCase(t) })),
      table: {
        headers: ['Nomor', 'Tipe', 'Pelanggan', 'Work Order', 'Status', 'Tanggal'],
        rows: docs.map((d) => [d.number, d.type, d.project.customer.name, d.workOrder?.number || '—', d.status, isoDate(d.date) || '—']),
      },
    }
  }

  if (type === 'asset') {
    const assets = await prisma.asset.findMany({ include: { workOrder: { select: { number: true } } } })
    return {
      kpi: [
        { label: 'Total Aset', value: assets.length, hint: 'terdaftar' },
        { label: 'Terpasang', value: assets.filter((a) => a.status === 'assigned').length, hint: 'assigned' },
        { label: 'Tersedia', value: assets.filter((a) => a.status === 'available').length, hint: 'available' },
        { label: 'Nilai', value: idrShort(assets.reduce((n, a) => n + (a.value || 0), 0)), hint: 'estimasi' },
      ],
      table: {
        headers: ['Kode', 'Nama', 'Kategori', 'Work Order', 'Status', 'Nilai'],
        rows: assets.map((a) => [a.code, a.name, a.category, a.workOrder?.number || '—', a.status, a.value ? `Rp ${a.value.toLocaleString('id-ID')}` : '—']),
      },
    }
  }

  if (type === 'audit') {
    const activities = await prisma.activity.findMany({ include: { user: { select: { name: true } }, project: { select: { code: true } } }, orderBy: { createdAt: 'desc' }, take: 300 })
    return {
      kpi: [
        { label: 'Aktivitas', value: activities.length, hint: 'tercatat' },
        { label: 'Work Order', value: activities.filter((a) => a.action === 'WORK_ORDER').length, hint: 'perubahan WO' },
        { label: 'Approval', value: activities.filter((a) => a.action === 'APPROVAL').length, hint: 'keputusan' },
        { label: 'Task', value: activities.filter((a) => a.action === 'TASK').length, hint: 'perubahan task' },
      ],
      table: {
        headers: ['Waktu', 'User', 'Aksi', 'Project', 'Detail'],
        rows: activities.map((a) => [a.createdAt.toISOString().slice(0, 16).replace('T', ' '), a.user.name, a.action, a.project?.code || '—', a.detail]),
      },
    }
  }

  // default: performa project
  const projects = await prisma.project.findMany({ include: { customer: { select: { name: true } }, workOrders: true, surveys: true, documents: true } })
  const withWo = projects.filter((p) => p.workOrders.length)
  const completed = withWo.filter((p) => p.workOrders.every((w) => w.statusId === 'done'))
  return {
    kpi: [
      { label: 'Project', value: projects.length, hint: 'total' },
      { label: 'Selesai', value: completed.length, hint: 'semua WO DONE' },
      { label: 'Rata-rata Progress', value: `${projects.length ? Math.round(projects.reduce((n, p) => n + p.progress, 0) / projects.length) : 0}%`, hint: 'per project' },
      { label: 'Terlambat', value: projects.filter((p) => p.dueDate && p.dueDate < new Date() && p.status !== 'selesai').length, hint: 'target terlewat' },
    ],
    table: {
      headers: ['Kode', 'Pelanggan', 'Status', 'Progress', 'WO', 'Survey', 'Dokumen', 'Mulai', 'Target'],
      rows: projects.map((p) => [p.code, p.customer.name, titleCase(p.status), `${p.progress}%`, p.workOrders.length, p.surveys.length, p.documents.length, isoDate(p.startDate) || '—', isoDate(p.dueDate) || '—']),
    },
  }
}

function teamName(id: string) {
  return { TEK: 'Tim Teknik', KOM: 'Tim Komersial', INF: 'Tim Infrastruktur', OPS: 'Tim Operasional', GEN: 'Umum' }[id] || id
}

function idrShort(value: number) {
  return `Rp ${(value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
}
