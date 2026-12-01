import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import fs from 'node:fs'
import path from 'node:path'

const prisma = new PrismaClient()

const ROOT = path.resolve(__dirname, '..')

type Sheet = { customers: string[][]; products: Record<string, string>; services: string[][]; branches: string[][]; statuses: string[][]; categories: string[]; teams: string[][] }
type WoRow = Record<string, string | number | null>
type TaskRow = { woId: string; team: string; date: string; ids: string[]; title: string; description: string; status: string }
type SeedClientRow = { site: string; customerId: string; cid: string; sid: string; status: string; name: string; alias: string; serviceName: string; productId: string; serviceType: string; capacity: string; xcId: string; group: string; vlan: string; router: string; bgp: string; asn: string; note: string }
type WoText = { textWo?: string; po?: string; msa?: string; fab?: string; quo?: string; activeDate?: string; comments?: string }

type InlineNode = { type: 'str'; value: string } | { type: 'seq'; children: string[] }
type BlockNode = InlineNode | { type: 'hardbreak' } | { type: 'doc'; children: BlockNode[] }

const SHEET: Sheet = readJson('data.json')
const WO_ROWS: WoRow[] = (readJson('data.json') as { netOperations: WoRow[] }).netOperations
const TASKS: TaskRow[] = readJson('tasks.json')
const WO_TEXTS: Record<string, WoText> = readJson('wo-texts.json')
/** Sheet CLIENT (589 layanan / 145 pelanggan) hasil ekstraksi seed/CLIENT.html — `client.json`. */
const CLIENT_ROWS: SeedClientRow[] = readJson('client.json') as SeedClientRow[]

const MONTHS: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 }
const STATUS_DONE = 'done'
const STATUS_PROGRESS = 'progress'
const BASE_DATE = new Date(Date.UTC(2026, 0, 2))

function readJson<T = unknown>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'src/seed', file), 'utf-8'))
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0')

/** Tenggat bawaan work order (hari) — sama dengan DEFAULT_WO_DAYS di src/lib/format.ts. */
const DEFAULT_WO_DAYS = 14

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim())
  if (slash) return new Date(Date.UTC(+slash[3], +slash[2] - 1, +slash[1]))
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (iso) return new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]))
  return null
}

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86400000)
const maxDate = (dates: Date[]) => new Date(Math.max(...dates.map((d) => d.getTime())))
const minDate = (dates: Date[]) => new Date(Math.min(...dates.map((d) => d.getTime())))

function oneLine(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/** Some work order rows only carry the branch/account prefix ("WO") in the Site column. */
function siteOf(value: unknown): string {
  const site = oneLine(value)
  return !site || site.toUpperCase() === 'WO' ? 'Jakarta' : site
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

function normalizeName(value: string): string {
  return value
    .toUpperCase()
    .replace(/^PT\.?\s+|^CV\.?\s+/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

/** Flatten structured document nodes into plain text (sequence refs resolved by context). */
function flatten(nodes: BlockNode[], ctx: { wo?: string; sid?: string }): string {
  return nodes
    .map((node) => {
      if (node.type === 'str') return node.value
      if (node.type === 'hardbreak') return '\n'
      if (node.type === 'doc') return flatten(node.children, ctx)
      const [kind, ...rest] = node.children
      if (kind === 'SID') return rest[0] && rest[0] !== 'TIDAK-DIKETAHUI' ? ctx.sid || rest[0] : ctx.sid || '—'
      if (kind === 'WO') return ctx.wo || rest.join('/')
      return rest.join('/')
    })
    .join('')
}

/** Split the legacy free-text work order into readable paragraphs. */
function splitLegacyText(raw: string | undefined): string[] {
  if (!raw) return []
  let text = raw.replace(/\r/g, '').replace(/!!+\s*WORK\s*ORDER\s*!!+/gi, '\n')
  text = text.replace(/[ \t]{2,}/g, ' ').replace(/\s*={3,}\s*/g, '\n')
  text = text.replace(/\s*(👥|📍|🧾|⚙️|⚙|🛠️|📅|📝)\s*/gu, (_m: string, icon: string) => `\n${icon} `)
  const fields = [
    'NAMA/INSTANSI', 'JENIS USAHA', 'ALAMAT', 'NPWP', 'Person in Charge (PIC)', 'No. HP PIC', 'No. HP',
    'Layanan', 'Kapasitas/Qty Awal', 'Kapasitas/Qty', 'Kapasitas', 'Alamat Pemasangan', 'Surat Penawaran',
    'Purchase Order', 'Sales Confirmation', 'Form Regis + PKS', 'Form Regis', 'BAST Layanan', 'Cid', 'CID',
    'SID', 'vlan-id', 'VLAN-ID', 'VLAN', 'IP', 'AS', 'PREFFIX', 'PREFIX', 'Tanggal Aktivasi', 'Tanggal Trial',
    'Tanggal Isolir', 'Tanggal Dismantle', 'Tanggal Upgrade', 'Tanggal Downgrade', 'Tanggal BOD',
    'Tanggal Perubahan Layanan', 'Tanggal Rilis WO', 'No. WO',
  ]
  for (const field of fields) {
    const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    text = text.replace(new RegExp(`([\\w)\\]])\\s?${escaped}\\s*:`, 'gi'), '$1\n' + field + ': ')
  }
  text = text.replace(/\n\s*\n+/g, '\n')
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

/** Build readable document paragraphs for one work order. */
function nodesFromLines(lines: string[]): BlockNode[] {
  return nodesFromLines(lines)
}

function buildDocumentNodes(rawText: string, header: { number: string; date: string }): BlockNode[] {
  const legacy = splitLegacyText(rawText)
  const lines: string[] = [
    'WORK ORDER',
    'Rapid Network · PT Media Cepat Indonesia',
    '',
    `Nomor WO: ${header.number}`,
    `Tanggal: ${header.date}`,
  ]
  if (legacy.length) {
    lines.push('')
    lines.push(...legacy)
  }
  lines.push('')
  lines.push('Dokumen ini dihasilkan dari data komersial (sheet Work Order) dan dapat disesuaikan sebelum diserahkan ke pelanggan.')
  return lines.map<BlockNode>((line) => (line ? { type: 'doc', children: [{ type: 'str', value: line }] } : { type: 'hardbreak' }))
}
interface CustomerRef {
  recordId: string
  name: string
}

async function main() {
  console.log('Reset database…')
  await prisma.$transaction([
    prisma.checklistItem.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.attachment.deleteMany(),
    prisma.approvalStep.deleteMany(),
    prisma.approval.deleteMany(),
    prisma.assetAssignment.deleteMany(),
    prisma.asset.deleteMany(),
    prisma.survey.deleteMany(),
    prisma.document.deleteMany(),
    prisma.task.deleteMany(),
    prisma.workOrder.deleteMany(),
    prisma.activity.deleteMany(),
    prisma.projectService.deleteMany(),
    prisma.project.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.vendor.deleteMany(),
    prisma.service.deleteMany(),
    prisma.product.deleteMany(),
    prisma.team.deleteMany(),
    prisma.status.deleteMany(),
    prisma.user.deleteMany(),
    prisma.branch.deleteMany(),
    prisma.setting.deleteMany(),
  ])

  const password = await bcrypt.hash('rapid123', 10)
  const users = [
    { id: 'u1', name: 'Hendra Wijaya', email: 'admin@rapid.net.id', role: 'Admin', phone: '0812-1000-0001' },
    { id: 'u2', name: 'Andi Pratama', email: 'director@rapid.net.id', role: 'Director', phone: '0812-1000-0002' },
    { id: 'u3', name: 'Sari Wulandari', email: 'manager@rapid.net.id', role: 'Manager', phone: '0812-1000-0003' },
    { id: 'u4', name: 'Budi Santoso', email: 'staff@rapid.net.id', role: 'Staff', phone: '0812-1000-0004' },
  ]

  // --- Reference data -------------------------------------------------------
  for (const [id, city, name, address, province] of SHEET.branches) {
    await prisma.branch.create({ data: { id, city, name, address, province, status: 'Active' } })
  }
  for (const u of users) {
    await prisma.user.create({ data: { ...u, password, branchId: '3174', active: true } })
  }
  for (const [id, name] of Object.entries(SHEET.products)) {
    await prisma.product.create({ data: { id, name } })
  }
  for (const [id, productId, name, description, bandwidth, status] of SHEET.services) {
    await prisma.service.create({ data: { id, productId, name, description, bandwidth, status } })
  }
  for (const [i, [id, name, color, description]] of SHEET.statuses.entries()) {
    await prisma.status.create({ data: { id, name, color, description, sort: i } })
  }
  for (const [id, name, description] of SHEET.teams) {
    await prisma.team.create({ data: { id, name, description } })
  }

  // --- Customers ------------------------------------------------------------
  const customerByCid = new Map<string, CustomerRef>()
  const customerByName = new Map<string, CustomerRef>()
  let customerSeq = 0

  async function createCustomer(customerId: string, name: string, extra: { alias?: string; site?: string; status?: string; note?: string } = {}) {
    customerSeq += 1
    const recordId = `C${pad(customerSeq, 3)}`
    await prisma.customer.create({
      data: {
        id: recordId,
        customerId,
        name,
        alias: extra.alias || null,
        site: extra.site || 'Jakarta',
        status: extra.status || 'Active',
        branchId: '3174',
        note: extra.note || null,
      },
    })
    const ref = { recordId, name }
    customerByCid.set(customerId, ref)
    customerByName.set(normalizeName(name), ref)
    return ref
  }

  const clientRows: SeedClientRow[] = []

  for (const row of CLIENT_ROWS) {
    let customer = customerByCid.get(row.cid)
    if (!customer) {
      customer = await createCustomer(row.cid || row.customerId, row.name, { alias: row.alias, site: row.site, status: row.status, note: row.note })
    }
    // Nama resmi diambil dari baris CLIENT pertama yang membawa nama pelanggan.
    if (!customer.name && row.name) customer.name = row.name
    clientRows.push({ ...row, name: customer.name || row.name })
  }

  // Work order clients that never appeared in the CLIENT sheet
  for (const wo of WO_ROWS) {
    const cid = oneLine(wo.cid)
    const clientName = oneLine(wo.client)
    if (!clientName) continue
    if (cid && customerByCid.has(cid)) continue
    if (customerByName.has(normalizeName(clientName))) continue
    await createCustomer(cid || `LOCAL-${pad(customerSeq + 1, 3)}`, clientName, { site: siteOf(wo.branchId) })
  }

  function findCustomer(wo: WoRow): CustomerRef {
    const cid = oneLine(wo.cid)
    if (cid && customerByCid.has(cid)) return customerByCid.get(cid)!
    const byName = customerByName.get(normalizeName(oneLine(wo.client)))
    if (byName) return byName
    throw new Error(`Pelanggan tidak ditemukan untuk ${wo.woId}`)
  }

  // --- Projects (one per customer + site) -----------------------------------
  const projectByKey = new Map<string, string>()
  const projectRecords: { id: string; key: string; customerId: string; customerName: string; site: string }[] = []

  async function ensureProject(customer: CustomerRef, site: string): Promise<string> {
    const key = `${customer.recordId}::${site}`
    const existing = projectByKey.get(key)
    if (existing) return existing
    const seq = projectRecords.length + 1
    const id = `P${pad(seq, 4)}`
    projectByKey.set(key, id)
    projectRecords.push({ id, key, customerId: customer.recordId, customerName: customer.name, site })
    await prisma.project.create({
      data: { id, code: `PRJ-2026-${pad(seq, 3)}`, name: `${customer.name} — ${site}`, customerId: customer.recordId, site, branchId: '3174', managerId: 'u3', startDate: BASE_DATE },
    })
    return id
  }

  // --- Services from the CLIENT sheet ---------------------------------------
  const serviceBySid = new Map<string, { id: string; projectId: string; customerId: string }>()
  let serviceSeq = 0
  const validServices = new Set(SHEET.services.map((s) => s[0]))

  for (const row of clientRows) {
    if (!row.sid || serviceBySid.has(row.sid)) continue
    const customer = customerByCid.get(row.cid)
    if (!customer) continue
    const projectId = await ensureProject(customer, row.site || 'Jakarta')
    serviceSeq += 1
    const id = `S${pad(serviceSeq, 3)}`
    await prisma.projectService.create({
      data: {
        id,
        projectId,
        customerId: customer.recordId,
        cid: row.cid,
        sid: row.sid,
        serviceId: validServices.has(row.serviceType) ? row.serviceType : 'VAS',
        productId: row.productId || null,
        serviceName: oneLine(row.serviceName) || row.serviceType,
        capacity: oneLine(row.capacity) || null,
        xcId: oneLine(row.xcId) || null,
        serviceGroup: oneLine(row.group) || null,
        vlan: oneLine(row.vlan) || null,
        router: oneLine(row.router) || null,
        bgpNeighbor: oneLine(row.bgp) || null,
        asn: oneLine(row.asn) || null,
        status: row.status || 'Active',
        note: oneLine(row.note) || null,
      },
    })
    serviceBySid.set(row.sid, { id, projectId, customerId: customer.recordId })
  }

  /**
   * Work order bisa menunjuk SID yang tidak ada (atau ada di project lain) pada sheet CLIENT.
   * Layanan milik pelanggan lain tidak diambil alih; selebihnya dicatat pada project work order
   * agar tab Layanan project dan pilihan SID saat membuat dokumen tidak kosong.
   */
  async function serviceForWorkOrder(sid: string, projectId: string, customer: CustomerRef, row: WoRow): Promise<{ id: string; projectId: string } | undefined> {
    // Placement '-' atau kosong berarti work order belum punya SID.
    if (!sid || sid === '-') return undefined
    const existing = serviceBySid.get(sid)
    if (existing) {
      // SID milik pelanggan lain tidak diambil alih.
      if (existing.customerId !== customer.recordId) return undefined
      return existing
    }
    serviceSeq += 1
    const id = `S${pad(serviceSeq, 3)}`
    const serviceType = oneLine(row.serviceType)
    await prisma.projectService.create({
      data: {
        id,
        projectId,
        customerId: customer.recordId,
        cid: oneLine(row.cid),
        sid,
        serviceId: validServices.has(serviceType) ? serviceType : 'VAS',
        productId: oneLine(row.productId) || null,
        serviceName: oneLine(row.serviceName) || serviceType || 'Layanan',
        capacity: oneLine(row.capacity) || null,
        xcId: oneLine(row.xcId) || null,
        serviceGroup: oneLine(row.group) || null,
        vlan: oneLine(row.vlan) || null,
        router: oneLine(row.router) || null,
        bgpNeighbor: oneLine(row.bgp) || null,
        asn: oneLine(row.asn) || null,
        status: oneLine(row.status) || 'Active',
        note: 'SID dari sheet Work Order (tidak tercatat di sheet CLIENT)',
      },
    })
    const created = { id, projectId, customerId: customer.recordId }
    serviceBySid.set(sid, created)
    return created
  }

  // --- Work orders ----------------------------------------------------------
  const tasksByWo = new Map<string, TaskRow[]>()
  for (const t of TASKS) {
    if (!tasksByWo.has(t.woId)) tasksByWo.set(t.woId, [])
    tasksByWo.get(t.woId)!.push(t)
  }

  let woSeq = 0
  let docSeq = 0
  let taskSeq = 0
  const projectDocs = new Map<string, Set<string>>()

  for (const row of WO_ROWS) {
    woSeq += 1
    const woId = `W${pad(woSeq, 4)}`
    const customer = findCustomer(row)
    const site = siteOf(row.branchId)
    const projectId = await ensureProject(customer, site)
    const sid = oneLine(row.sid)
    const service = await serviceForWorkOrder(sid, projectId, customer, row)
    const contactDate = parseDate(oneLine(row.date)) || BASE_DATE
    const done = oneLine(row.status) === 'done'
    const meta = WO_TEXTS[oneLine(row.woId)] || {}
    // Tenggat WO: tanggal aktif bila ada; selain itu 14 hari setelah tanggal order.
    // Tenggat tidak boleh sebelum tanggal order (beberapa tanggal aktif di sheet lebih awal).
    const active = parseDate(oneLine(meta.activeDate))
    const dueDate = active && active.getTime() >= contactDate.getTime() ? active : addDays(contactDate, DEFAULT_WO_DAYS)
    const dateLabel = `${contactDate.getUTCDate()}/${contactDate.getUTCMonth() + 1}/${contactDate.getUTCFullYear()}`
    const preparedNodes = (row.text as unknown as { children?: BlockNode[] } | null)?.children
    const documentNodes = preparedNodes?.length ? preparedNodes : buildDocumentNodes(meta.textWo || '', { number: oneLine(row.woId), date: dateLabel })

    await prisma.workOrder.create({
      data: {
        id: woId,
        number: oneLine(row.woId),
        projectId,
        serviceId: service?.id || null,
        branchId: '3174',
        creatorId: 'u3',
        contactDate,
        dueDate,
        category: oneLine(row.category),
        serviceName: oneLine(row.serviceName) || oneLine(row.serviceType),
        serviceType: oneLine(row.serviceType) || null,
        capacity: oneLine(row.capacity) || null,
        installationAddress: oneLine(row.installationAddress) || null,
        picName: oneLine(row.picName) || null,
        phone: oneLine(row.phone) || null,
        statusId: done ? STATUS_DONE : STATUS_PROGRESS,
        vendorCode: oneLine(row.vendorCode) || null,
        activeDate: oneLine(meta.activeDate) || null,
        notes: oneLine(meta.comments) || null,
        textWo: meta.textWo || null,
        textJson: JSON.stringify({ nodes: { children: documentNodes } }),
      },
    })

    // Documents derived from the sales sheet
    const docs = projectDocs.get(projectId) || new Set<string>()
    const docTypes: [string, boolean][] = [
      ['QUO', true],
      ['PO', Boolean(oneLine(meta.po))],
      ['MSA', Boolean(oneLine(meta.msa))],
      ['FAB', Boolean(oneLine(meta.fab))],
    ]
    for (const [type, present] of docTypes) {
      if (!present) continue
      docSeq += 1
      const number = `${type}/${row.year}/${pad(Number(row.month) || 1)}/${pad(docSeq, 4)}`
      await prisma.document.create({
        data: {
          id: `D${pad(docSeq, 4)}`,
          number,
          type,
          projectId,
          workOrderId: woId,
          status: type === 'QUO' ? (done ? 'issued' : 'pending') : 'selesai',
          creatorId: 'u3',
          date: contactDate,
          note: type === 'QUO' ? 'Penawaran komersial (turunan sheet Work Order)' : `Terdokumentasi pada sheet Work Order (${type})`,
          dataJson: JSON.stringify({ source: 'sheet Work Order' }),
        },
      })
      if (!docs.has(type)) docs.add(type)
    }
    projectDocs.set(projectId, docs)

    // Tasks per division (TEK / KOM / INF / OPS) from the sheet
    for (const [i, t] of (tasksByWo.get(oneLine(row.woId)) || []).entries()) {
      taskSeq += 1
      const taskDate = parseDate(t.date) || contactDate
      const teamId = ['TEK', 'KOM', 'INF', 'OPS'].includes(t.team) ? t.team : 'GEN'
      await prisma.task.create({
        data: {
          id: `T${pad(taskSeq, 4)}`,
          number: t.ids.length ? t.ids.join(' · ').slice(0, 300) : null,
          workOrderId: woId,
          projectId,
          teamId,
          title: oneLine(t.title).slice(0, 300),
          description: oneLine(t.description),
          assigneeId: ['u4', 'u3', 'u1'][(i + woSeq) % 3],
          creatorId: 'u3',
          status: t.status === 'done' ? 'done' : 'progress',
          priority: t.status === 'done' ? 'Medium' : 'High',
          contactDate: taskDate,
          dueDate: addDays(taskDate, 5),
        },
      })
    }
  }

  // --- Persist projects with derived progress -------------------------------
  // (Projects are created lazily above; enrich them here.)
  const allWo = await prisma.workOrder.groupBy({ by: ['projectId'], _count: { _all: true } })
  const woPerProject = new Map(allWo.map((r) => [r.projectId, r._count._all]))
  const detail = await prisma.workOrder.findMany({ select: { projectId: true, contactDate: true, statusId: true, category: true } })
  const woDetail = new Map<string, { dates: Date[]; statuses: string[]; categories: string[] }>()
  const catCount = new Map<string, number>()
  for (const d of detail) {
    const entry = woDetail.get(d.projectId) || { dates: [], statuses: [], categories: [] }
    entry.dates.push(d.contactDate)
    entry.statuses.push(d.statusId)
    entry.categories.push(d.category)
    woDetail.set(d.projectId, entry)
    catCount.set(d.category, (catCount.get(d.category) || 0) + 1)
  }
  const surveyCount = await prisma.survey.groupBy({ by: ['projectId'], _count: { _all: true } })
  const surveyPerProject = new Map(surveyCount.map((r) => [r.projectId, r._count._all]))

  // --- The activity feed (from the 10 most common categories) --------------
  const topCategories = [...catCount.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)

  for (const p of projectRecords) {
    const projectWo = woDetail.get(p.id) || { dates: [], statuses: [], categories: [] }
    const docs = projectDocs.get(p.id) || new Set<string>()
    const total = projectWo.statuses.length
    const done = projectWo.statuses.filter((s) => s === STATUS_DONE).length
    const categories = topCategories.length ? projectWo.categories : []
    const surveys = surveyPerProject.get(p.id) || 0
    const status = total === 0 ? 'draft' : done === total ? 'selesai' : 'aktif'
    const progress = total ? Math.round((done / total) * 100) : 0
    const start = projectWo.dates.length ? minDate(projectWo.dates) : BASE_DATE
    const end = projectWo.dates.length ? maxDate(projectWo.dates) : BASE_DATE
    const activePriorities = projectWo.categories.includes('DISMANTLE') ? 'High' : projectWo.statuses.includes('progress') && projectWo.statuses.length > 0 ? 'High' : 'Medium'
    // Stage mengikuti 13 tahap delivery (docs/index.html), diturunkan dari kondisi project:
    // belum ada WO -> Request Received; baru sebagian WO selesai -> Execution;
    // semua WO selesai tetapi BAST belum tersedia -> BAST; lengkap -> Completed.
    const pendingCategories = projectWo.categories.filter((_, i) => projectWo.statuses[i] !== STATUS_DONE)
    const stageOfProject =
      total === 0
        ? 'Request Received'
        : done === total
          ? docs.has('BAST')
            ? 'Completed'
            : 'BAST'
          : done === 0
            ? docs.size > 0
              ? 'Scheduling'
              : surveys > 0
                ? 'Work Order'
                : 'Survey'
            : pendingCategories.includes('DISMANTLE')
              ? 'Verification'
              : 'Execution'
    await prisma.project.update({
      where: { id: p.id },
      data: {
        status,
        progress,
        priority: activePriorities,
        stage: stageOfProject,
        startDate: start,
        dueDate: addDays(end, 14),
        completedAt: status === 'selesai' ? end : null,
        description: [
          `Kegiatan layanan untuk ${p.customerName} pada site ${p.site}.`,
          docs.size ? `Dokumen tersedia: ${[...docs].join(', ')}.` : 'Dokumen layanan belum lengkap.',
          surveys ? `${surveys} survey tersedia.` : 'Belum ada survey.',
          categories.length ? `Jenis pekerjaan: ${[...new Set(categories)].map(titleCase).join(', ')}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      },
    })
  }

  // --- Surveys (derived from WOs whose history mentions "Survei") ----------
  const surveySeeds = [
    'WO/3174/2026/I/0002',
    'WO/3174/2026/X/0253',
    'WO/3174/2026/X/0257',
    'WO/3174/2026/X/0252',
    'WO/3174/2026/VII/0160',
    'WO/3174/2026/IX/0234',
    'WO/3174/2026/VI/0137',
    'WO/3174/2026/VIII/0204',
  ]
  let surveySeq = 0
  for (const number of surveySeeds) {
    const wo = await prisma.workOrder.findUnique({ where: { number } })
    if (!wo) continue
    surveySeq += 1
    await prisma.survey.create({
      data: {
        id: `K${pad(surveySeq, 4)}`,
        number: `SRV/${wo.number.split('/')[1]}/2026/${pad(surveySeq, 4)}`,
        workOrderId: wo.id,
        projectId: wo.projectId,
        branchId: '3174',
        surveyorId: surveySeq % 2 ? 'u4' : 'u3',
        date: addDays(wo.contactDate, -3),
        status: surveySeq % 3 === 0 ? 'submitted' : 'approved',
        observations: 'Rute jalur tersedia dan dapat dilalui; duct existing siap digunakan.',
        distance: String(120 + surveySeq * 35),
        core: String(4 + (surveySeq % 4)),
        rx: `-${14 + surveySeq}`,
        los: 'Clear',
        recommendation: 'Lanjutkan penarikan jalur dan aktivasi sesuai SOP.',
        constraint: surveySeq % 2 ? 'Perlu izin akses pengelola gedung.' : null,
        note: null,
      },
    })
  }

  // --- Assets (registered equipment, partially assigned to WOs) ------------
  const assetDefs: [string, string, string, string, string][] = [
    ['Router Core', 'Network', 'Cisco-class', 'RC-9000', '3174'],
    ['Switch L3 48p', 'Network', 'Juniper-class', 'SW-4800', '3174'],
    ['ONT GPON', 'CPE', 'Huawei-class', 'HG-8245', '3174'],
    ['OTDR', 'Tools', 'Exfo-class', 'MAX-715', '3174'],
    ['Fusion Splicer', 'Tools', 'Fujikura-class', 'FSM-90S', '3329'],
    ['Optical Power Meter', 'Tools', 'Fluke-class', 'FTK-1000', '3310'],
    ['Laptop Engineer', 'IT', 'Lenovo-class', 'TP-T14', '3174'],
    ['UPS 3kVA', 'Power', 'APC-class', 'SRT-3K', '3174'],
    ['Media Converter', 'CPE', 'Generic', 'MC-1G', '3174'],
    ['Patch Cord SC-LC', 'Passive', 'Generic', 'PC-SCLC', '3174'],
  ]
  const openWos = await prisma.workOrder.findMany({ where: { statusId: STATUS_PROGRESS }, orderBy: { contactDate: 'asc' }, take: assetDefs.length })
  for (const [i, [name, category, brand, model, branchId]] of assetDefs.entries()) {
    const linked = openWos[i]
    await prisma.asset.create({
      data: {
        id: `A${pad(i + 1, 4)}`,
        code: `AST-${pad(i + 1, 4)}`,
        name,
        category,
        brand,
        model,
        serial: `SN${100000 + (i + 1) * 7919}`,
        branchId,
        location: linked ? 'Site pelanggan' : 'Gudang',
        condition: 'Good',
        status: linked ? 'assigned' : 'available',
        value: 2500000 * (i + 1),
        workOrderId: linked?.id || null,
        projectId: linked?.projectId || null,
        acquiredAt: addDays(BASE_DATE, -(i + 1) * 10),
      },
    })
    if (linked) {
      await prisma.assetAssignment.create({
        data: { id: `AS${pad(i + 1, 4)}`, assetId: `A${pad(i + 1, 4)}`, userId: 'u4', workOrderId: linked.id, note: `Dipakai untuk ${linked.number}`, date: linked.contactDate },
      })
    }
  }

  // --- Approvals (derived from trial / BOD / dismantle / isolir work orders) ---
  const approvalWos = await prisma.workOrder.findMany({
    where: { category: { in: ['TRIAL', 'BOD', 'DISMANTLE', 'ISOLIR'] } },
    orderBy: { contactDate: 'desc' },
    take: 12,
  })
  let apvSeq = 0
  for (const wo of approvalWos) {
    apvSeq += 1
    await prisma.approval.create({
      data: {
        id: `APV-${pad(apvSeq, 3)}`,
        kind: 'wo',
        ref: wo.number,
        title: `Persetujuan ${titleCase(wo.category)} — ${wo.number}`,
        projectId: wo.projectId,
        workOrderId: wo.id,
        requesterId: 'u3',
        date: addDays(wo.contactDate, 1),
        status: 'pending',
        steps: {
          create: [
            { id: `APS${pad(apvSeq, 3)}1`, name: 'Verifikasi Manager', status: 'pending' },
            { id: `APS${pad(apvSeq, 3)}2`, name: 'Persetujuan Director', status: 'pending' },
          ],
        },
      },
    })
  }

  // --- Activity feed --------------------------------------------------------
  const recentWo = await prisma.workOrder.findMany({ orderBy: { contactDate: 'desc' }, take: 24 })
  let actSeq = 0
  for (const wo of recentWo) {
    actSeq += 1
    await prisma.activity.create({
      data: { id: `AC${pad(actSeq, 4)}`, userId: 'u3', projectId: wo.projectId, action: 'WORK_ORDER', detail: `Work order ${wo.number} (${titleCase(wo.category)}) untuk ${wo.serviceName}`, createdAt: wo.contactDate },
    })
  }
  const recentTasks = await prisma.task.findMany({ orderBy: { contactDate: 'desc' }, take: 16 })
  for (const t of recentTasks) {
    actSeq += 1
    await prisma.activity.create({
      data: { id: `AC${pad(actSeq, 4)}`, userId: t.assigneeId || 'u4', projectId: t.projectId, action: 'TASK', detail: `Task ${t.teamId} — ${t.title} (${t.status === 'done' ? 'selesai' : 'progress'})`, createdAt: t.contactDate || new Date() },
    })
  }

  // --- Settings -------------------------------------------------------------
  const settings: [string, string][] = [
    ['appName', 'MDP'],
    ['appLongName', 'Management Data Project'],
    ['org', 'PT Media Cepat Indonesia'],
    ['orgShort', 'Rapid Network'],
    ['tagline', 'Internet Service Provider & System Integrator'],
    ['tz', 'Asia/Jakarta'],
    ['cur', 'IDR'],
    ['dfmt', 'DD MMM YYYY'],
    ['logoText', 'RPD'],
    ['website', 'https://rapid.net.id'],
    ['email', 'admin@rapid.net.id'],
    ['phone', '(0283) 617 4011'],
    ['social', '@rapidnetwork.id'],
    ['headOffice', 'Jl. Anggrek No.91F Gandasuli, Kec. Brebes, Jawa Tengah, 52215'],
    ['profile', 'PT. Media Cepat Indonesia, dikenal dengan merek dagang Rapid Network, adalah perusahaan berbasis teknologi yang bergerak dalam penyediaan layanan akses internet berkecepatan tinggi, solusi jaringan, serta pengembangan dan pengelolaan infrastruktur telekomunikasi modern.'],
    ['vision', 'Mempersembahkan produk dan jasa layanan internet terbaik dengan berorientasi pada kepuasan pelanggan.'],
    ['mission1', 'Mengutamakan profesionalisme dan pelayanan terbaik untuk merawat kepercayaan dan kepuasan pelanggan.'],
    ['mission2', 'Bergerak cepat, inovatif dan solutif dalam memenuhi kebutuhan pelanggan.'],
    ['mission3', 'Memberi nilai perubahan positif bagi masyarakat dengan mendukung ekonomi digital.'],
    ['mission4', 'Berkomitmen mengembangkan infrastruktur jaringan di seluruh penjuru negeri.'],
    ['sla', 'SLA hingga 99,5%'],
    ['support', 'Support NOC 24/7'],
    ['license1', 'ISP (Kemkomdigi) — NOMOR 675/TEL.02.02/2020'],
    ['license2', 'Jaringan Tetap Lokal (Kemkomdigi) — NOMOR 215/TEL.01.02/2020'],
    ['license3', 'Jaringan Tertutup (Kemkomdigi) — NOMOR 424/TEL.04.02/2024'],
    ['license4', 'Pendirian PT (Kemenkumham) — No. AHU-0040517.AH.01.01 Tahun 2020'],
    ['license5', 'One Single Submission (BKPM) — NIB: 0220204881794'],
    ['license6', 'Anggota Resmi APJII'],
    ['brandLine', '#OneStopDigitalSolution'],
    ['seed', 'Google Sheets CLIENT, WORK ORDER, TEK, KOM, INF, OPS + Compro Rapid Network 2026'],
    ['demoPassword', 'rapid123'],
  ]
  for (const [key, value] of settings) {
    await prisma.setting.create({ data: { key, value } })
  }

  const summary = {
    customers: await prisma.customer.count(),
    projects: await prisma.project.count(),
    services: await prisma.projectService.count(),
    workOrders: await prisma.workOrder.count(),
    tasks: await prisma.task.count(),
    documents: await prisma.document.count(),
    surveys: await prisma.survey.count(),
    approvals: await prisma.approval.count(),
    assets: await prisma.asset.count(),
    activities: await prisma.activity.count(),
  }
  console.log('Seed selesai:', summary)
  void woPerProject
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
