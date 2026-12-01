'use client'

import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { FormModal } from '@/components/form'
import { Badge, Card, KeyValue, StatusBadge } from '@/components/atoms'
import { WorkOrderPopup } from '@/components/work-order-popup'
import { can, fmtDate, TASK_STATUS_LABEL, teamName, titleCase } from '@/lib/format'
import { useUI } from '@/lib/ui'
import { PriorityBadge } from '@/components/atoms'

export type BundleTask = {
  id: string
  number: string | null
  title: string
  status: string
  priority: string
  teamId: string
  teamName: string
  assignee: { id: string; name: string } | null
  workOrderId: string
  workOrderNumber: string
  start: string | null
  due: string | null
}

export type Bundle = {
  ok: boolean
  project: {
    id: string
    code: string
    name: string
    site: string
    status: string
    stage: string
    priority: string
    progress: number
    startDate: string | null
    dueDate: string | null
    customer: string
    workOrderTotal: number
    workOrderDone: number
  }
  workOrders: { id: string; number: string; category: string; statusId: string; date: string | null }[]
  tasks: BundleTask[]
  surveys: { id: string; number: string; status: string; date: string | null; surveyor: string | null }[]
  documents: { id: string; number: string; type: string; status: string; date: string | null; version: number }[]
  assets: { id: string; code: string; name: string; category: string; status: string; holder: string | null }[]
  approvals: { id: string; title: string; status: string; date: string | null; steps: { name: string; status: string }[] }[]
  activities: { id: string; detail: string; user: string; at: string }[]
  events?: { id: string; title: string; type: string; date: string | null; time: string | null }[]
  tickets?: { id: string; title: string; severity: string; status: string }[]
}

/**
 * Satu loader per project untuk SEMUA tab (Overview, Tasks, Board, Timeline, Calendar,
 * Documents, Survey, Work Order, Assets, Approvals, Activity) seperti index.html.
 */
export function useProjectBundle(id: string) {
  const [state, setState] = useState<{ data: Bundle | null; error: string | null; tick: number }>({ data: null, error: null, tick: 0 })
  const reload = () => setState((s) => ({ ...s, tick: s.tick + 1, data: null }))
  useEffect(() => {
    if (!id) return
    api
      .get<Bundle>(`/api/projects/bundled?id=${encodeURIComponent(id)}`)
      .then((data) => setState({ data, error: data.ok ? null : 'Project tidak ditemukan', tick: 0 }))
      .catch((e: Error) => setState({ data: null, error: e.message, tick: 0 }))
  }, [id, state.tick])
  return { ...state, reload }
}

/* ------------------------------ Overview ------------------------------ */

const STAGES = [
  'Request Received', 'Data Verification', 'Survey', 'Survey Review', 'Feasibility Review',
  'Document Preparation', 'Approval', 'Work Order', 'Scheduling', 'Execution', 'Verification', 'BAST', 'Completed',
]

export function ProjectStageStepper({ stage }: { stage: string }) {
  const idx = Math.max(0, STAGES.indexOf(stage))
  return (
    <div className="stepper">
      {STAGES.map((s, i) => (
        <div key={s} className={`stp ${i < idx ? 'done' : i === idx ? 'cur' : ''}`} title={s}>
          <i>{i < idx ? '✓' : i + 1}</i>
          <span style={{ display: 'block', fontSize: 9.5, lineHeight: 1.15 }}>{s}</span>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------ Tasks table ------------------------------ */

export function TasksTab({ bundle, onReload, onOpenTask }: { bundle: Bundle; onReload: () => void; onOpenTask: (id: string) => void }) {
  const [woOpen, setWo] = useState<string | null>(null)
  const { toast } = useUI()
  const [filter, setFilter] = useState('')

  useEffect(() => {
    if (!bundle.tasks.length) return
  }, [bundle.tasks.length])

  const change = async (taskId: string, status: string) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, { status })
      toast('Status task diperbarui', 'ok', TASK_STATUS_LABEL[status])
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal', 'err')
    }
    onReload()
  }

  const rows = bundle.tasks.filter((t) => !filter || t.teamId === filter)
  if (!rows.length)
    return (
      <Card>
        <div className="empty">
          <b>Belum ada task</b>
          <div>Task dibuat per divisi pada work order. Buka work order dan tambahkan task untuk divisi TEK/KOM/INF/OPS.</div>
        </div>
      </Card>
    )

  return (
    <Card title={`${bundle.tasks.length} task`} np action={<TeamFilter value={filter} onChange={setFilter} />}>
      <table className="t">
        <thead>
          <tr>
            <th>Task</th>
            <th>Work Order</th>
            <th>Divisi</th>
            <th>PIC</th>
            <th>Prioritas</th>
            <th>Tenggat</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td>
                <button type="button" onClick={() => onOpenTask(t.id)} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>
                  <b>{t.title}</b>
                  <div className="mu">{t.number || t.id}</div>
                </button>
              </td>
              <td className="nw">
                <button type="button" className="lnk" onClick={(e) => { e.stopPropagation(); t.workOrderId && setWo(t.workOrderId) }}>{t.workOrderNumber}</button>
              </td>
              <td>
                <Badge label={t.teamId} color="blue" />
              </td>
              <td>{t.assignee?.name || <span className="mu">—</span>}</td>
              <td>
                <PriorityBadge priority={t.priority} />
              </td>
              <td className="nw">{fmtDate(t.due)}</td>
              <td>
                <select className="inp" style={{ height: 26, fontSize: 12 }} value={t.status} onChange={(e) => change(t.id, e.target.value)}>
                  {['todo', 'progress', 'in_review', 'done'].map((s) => (
                    <option key={s} value={s}>
                      {TASK_STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {woOpen ? <WorkOrderPopup id={woOpen} onClose={() => setWo(null)} /> : null}
    </Card>
  )
}

function TeamFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select className="inp" style={{ height: 28 }} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Semua divisi</option>
      {['TEK', 'KOM', 'INF', 'OPS'].map((t) => (
        <option key={t} value={t}>
          {teamName(t)}
        </option>
      ))}
    </select>
  )
}

/* ------------------------------ Board ------------------------------ */

export function TaskBoardTab({ bundle, onReload, onOpenTask }: { bundle: Bundle; onReload: () => void; onOpenTask: (id: string) => void }) {
  const { toast } = useUI()
  const [drag, setDrag] = useState<string | null>(null)
  const [team, setTeam] = useState('TEK')
  const columns = ['todo', 'progress', 'in_review', 'done']
  const list = bundle.tasks.filter((t) => t.teamId === team)

  const move = async (taskId: string, status: string) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, { status })
      toast('Task dipindahkan', 'ok', TASK_STATUS_LABEL[status])
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal memindahkan task', 'err')
    }
    onReload()
  }

  return (
    <>
      <div className="note mb hide-sm">Drag kartu antar kolom untuk mengubah status task. Setiap divisi punya board sendiri.</div>
      <div className="tabs">
        {['TEK', 'KOM', 'INF', 'OPS'].map((t) => (
          <button key={t} className={t === team ? 'on' : ''} onClick={() => setTeam(t)}>
            {teamName(t)} <span className="mu">({bundle.tasks.filter((x) => x.teamId === t).length})</span>
          </button>
        ))}
      </div>
      <div className="kb">
        {columns.map((status) => {
          const items = list.filter((t) => t.status === status)
          return (
            <div
              className="kc"
              key={status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (drag) move(drag, status)
                setDrag(null)
              }}
            >
              <h4>
                <span>{TASK_STATUS_LABEL[status]}</span>
                <span>{items.length}</span>
              </h4>
              {items.map((t) => (
                <div key={t.id} className="kcard" draggable onDragStart={() => setDrag(t.id)} onDragEnd={() => setDrag(null)} style={{ opacity: drag === t.id ? 0.5 : 1 }}>
                  <button type="button" className="ti" onClick={() => onOpenTask(t.id)} style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
                    {t.title}
                  </button>
                  <div className="mu" style={{ fontSize: 12 }}>
                    {t.workOrderNumber}
                  </div>
                  <div className="mu" style={{ fontSize: 11 }}>
                    {t.number || t.id}
                  </div>
                  <div className="ft">
                    <PriorityBadge priority={t.priority} />
                    <span className="sp" />
                    <span>{fmtDate(t.due)}</span>
                    {t.assignee ? <span className="mu">{t.assignee.name}</span> : null}
                  </div>
                </div>
              ))}
              {!items.length ? <div className="mu" style={{ padding: 10, textAlign: 'center', fontSize: 12 }}>Kosong</div> : null}
            </div>
          )
        })}
      </div>
    </>
  )
}

/* ------------------------------ Timeline (Gantt) ------------------------------ */

export function TimelineTab({ bundle, onOpenTask }: { bundle: Bundle; onOpenTask: (id: string) => void }) {
  const tasks = bundle.tasks.filter((t) => t.start && t.due)
  if (!tasks.length) return <Card><div className="empty"><b>Belum ada data timeline</b><div>Task dengan tanggal mulai & tenggat akan muncul di sini.</div></div></Card>

  const toTime = (d: string) => new Date(`${d}T00:00:00Z`).getTime()
  const todayIso = new Date().toISOString().slice(0, 10)
  const start = Math.min(...tasks.map((t) => toTime(t.start!)), ...(bundle.project.startDate ? [toTime(bundle.project.startDate)] : []), toTime(todayIso) - 14 * 86400000)
  const end = Math.max(...tasks.map((t) => toTime(t.due!)), ...(bundle.project.dueDate ? [toTime(bundle.project.dueDate)] : []), toTime(todayIso) + 14 * 86400000)
  const day = 86400000
  const days = Math.max(1, Math.round((end - start) / day) + 1)
  const W = 12
  const today = new Date().toISOString().slice(0, 10)
  const todayX = ((toTime(today) - start) / day) * W
  const months: { label: string; left: number }[] = []
  const cursor = new Date(start)
  cursor.setUTCDate(1)
  while (cursor.getTime() <= end) {
    months.push({ label: cursor.toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }), left: ((cursor.getTime() - start) / day) * W })
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }

  const ms = [
    { n: 'Survey selesai', d: bundle.surveys[0]?.date, done: bundle.surveys.some((s) => s.status === 'approved') },
    { n: 'Work order diterbitkan', d: bundle.workOrders[0]?.date, done: bundle.workOrders.length > 0 },
    { n: 'Target selesai project', d: bundle.project.dueDate, done: bundle.project.stage === 'Completed' },
  ]

  return (
    <>
      <div className="note mb hide-sm">Bar biru muda = rencana, bagian biru tua = progres. Belah ketupat = milestone. Garis merah = hari ini.</div>
      <div className="gt">
        <div className="gl">
          <div className="gh">Task / Milestone</div>
          {tasks.map((t) => (
            <div className="row" key={t.id} title={t.title} onClick={() => onOpenTask(t.id)} style={{ cursor: 'pointer' }}>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
              <span className="mu" style={{ fontSize: 11 }}>{t.teamId}</span>
            </div>
          ))}
          {ms.map((m) => (
            <div className="row" key={m.n}>
              <span style={{ flex: 1 }}>◆ {m.n}</span>
            </div>
          ))}
        </div>
        <div className="gr">
          <div style={{ width: days * W, position: 'relative' }}>
            <div className="mh2">
              {months.map((m) => (
                <span key={m.label} style={{ left: Math.max(0, m.left) }}>
                  {m.label}
                </span>
              ))}
            </div>
            {tasks.map((t) => {
              const left = ((toTime(t.start!) - start) / day) * W
              const width = Math.max(W, ((toTime(t.due!) - toTime(t.start!)) / day + 1) * W)
              const pct = t.status === 'done' ? 100 : t.status === 'in_review' ? 85 : t.status === 'progress' ? 55 : 0
              return (
                <div className="grow" key={t.id}>
                  <div className="bar" style={{ left, width }} title={`${t.title}: ${fmtDate(t.start)} → ${fmtDate(t.due)}`}>
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
            {ms.map((m) => (
              <div className="grow" key={m.n}>
                {m.d ? <div className={`ms ${m.done ? 'd' : ''}`} style={{ left: Math.max(0, ((toTime(m.d) - start) / day) * W - 7) }} title={m.n} /> : null}
              </div>
            ))}
            {todayX >= 0 && todayX <= days * W ? <div className="today" style={{ left: todayX }} /> : null}
          </div>
        </div>
      </div>
    </>
  )
}

/* ------------------------------ Calendar ------------------------------ */

const TYPE_COLOR: Record<string, string> = {
  'Site survey': '#8270DB',
  Installation: '#0C66E4',
  'Customer Meeting': '#22A06B',
  'Delivery Deadline': '#C9372C',
  'Document Deadline': '#E56910',
  Internal: '#5E6C84',
  Task: '#1D9AAA',
}

export function CalendarTab({ bundle, month, onMonth }: { bundle: Bundle; month: string; onMonth: (m: string) => void }) {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1))
  const startWeekday = (first.getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: (string | null)[] = []
  for (let i = 0; i < startWeekday; i += 1) cells.push(null)
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  while (cells.length % 7) cells.push(null)

  const items = [
    ...(bundle.events || []).map((e) => ({ date: e.date, title: e.title, type: e.type, time: e.time })),
    ...bundle.tasks.map((t) => ({ date: t.due, title: `Tenggat: ${t.title}`, type: 'Task', time: null })),
    ...bundle.surveys.map((s) => ({ date: s.date, title: `Survey ${s.number}`, type: 'Site survey', time: null })),
    ...(bundle.project.dueDate ? [{ date: bundle.project.dueDate, title: 'Target selesai project', type: 'Delivery Deadline', time: null }] : []),
  ]
  const today = new Date().toISOString().slice(0, 10)

  const shift = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1))
    onMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <>
      <div className="tb">
        <button className="btn" onClick={() => shift(-1)}>‹</button>
        <b style={{ minWidth: 140, textAlign: 'center' }}>{first.toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <button className="btn" onClick={() => shift(1)}>›</button>
        <button className="btn" onClick={() => onMonth(today.slice(0, 7))}>Hari ini</button>
        <span className="sp" />
        {Object.entries(TYPE_COLOR).slice(0, 5).map(([type, color]) => (
          <span key={type} className="mu" style={{ fontSize: 11.5 }}>
            <i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: color, marginRight: 4 }} />
            {type}
          </span>
        ))}
      </div>
      <div className="cal">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
          <div className="dh" key={d}>
            {d}
          </div>
        ))}
        {cells.map((c, i) => {
          if (!c) return <div className="dc o" key={`empty-${i}`} />
          const dayItems = items.filter((x) => x.date === c)
          return (
            <div className={`dc ${c === today ? 'td' : ''}`} key={c}>
              <span className="dn2">{Number(c.slice(8))}</span>
              {dayItems.slice(0, 3).map((x, j) => (
                <span className="ev" key={j} style={{ background: TYPE_COLOR[x.type] || '#5E6C84' }} title={x.title}>
                  {x.title}
                </span>
              ))}
              {dayItems.length > 3 ? <span className="mu" style={{ fontSize: 10.5 }}>+{dayItems.length - 3} lagi</span> : null}
            </div>
          )
        })}
      </div>
    </>
  )
}

/* ------------------------------ Documents / Survey / WO / Assets / Approvals / Activity ------------------------------ */

/** Tipe dokumen yang bisa dibuat dari tab Dokumen project. */
export const DOC_TYPES = ['MSA', 'FAB', 'BAST', 'QUO', 'PO', 'RPT'] as const

const DOC_HINT: Record<string, string> = {
  MSA: 'Perjanjian layanan induk',
  FAB: 'Berita acara pemasangan',
  BAST: 'Berita acara serah terima',
  QUO: 'Penawaran',
  PO: 'Purchase order',
  RPT: 'Laporan delivery',
}

export function DocumentsTab({ bundle, onReload, canDelete = false }: { bundle: Bundle; onReload?: () => void; canDelete?: boolean }) {
  const { user } = useAuth()
  const { toast, askReason } = useUI()
  const [createType, setCreateType] = useState<string | null>(null)
  const canCreate = can(user?.role, 'Documents', 'generate')

  const remove = (doc: Bundle['documents'][number]) =>
    askReason(`Hapus dokumen ${doc.number}`, async (reason) => {
      try {
        await api.delete(`/api/documents/${doc.id}`, { reason })
        toast('Dokumen dihapus', 'ok', doc.number)
        onReload?.()
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Gagal menghapus dokumen', 'err')
      }
    }, 'Hapus')

  return (
    <>
      <Card
        title="Dokumen"
        np
        action={
          canCreate ? (
            <span className="row" style={{ gap: 6 }}>
              {DOC_TYPES.map((type) => (
                <button key={type} className="btn sm" onClick={() => setCreateType(type)} title={DOC_HINT[type]}>
                  + {type}
                </button>
              ))}
            </span>
          ) : null
        }
      >
        {bundle.documents.length ? (
          <table className="t rows-card">
            <thead>
              <tr>
                <th>Nomor</th>
                <th>Tipe</th>
                <th>Versi</th>
                <th>Status</th>
                <th>Tanggal</th>
                {canDelete ? <th style={{ width: 44 }} aria-label="Aksi" /> : null}
              </tr>
            </thead>
            <tbody>
              {bundle.documents.map((d) => (
                <tr key={d.id}>
                  <td><b>{d.number}</b></td>
                  <td><Badge label={d.type} color="blue" /></td>
                  <td>v{d.version}</td>
                  <td><StatusBadge status={d.status} /></td>
                  <td className="nw">{fmtDate(d.date)}</td>
                  {canDelete ? (
                    <td className="nw">
                      <button className="ib dn" onClick={() => remove(d)} aria-label={`Hapus ${d.number}`} title="Hapus dokumen">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <b>Belum ada dokumen</b>
            <div>MSA / FAB / BAST project ini belum tercatat.</div>
            {canCreate ? (
              <div className="row" style={{ gap: 6, justifyContent: 'center', marginTop: 10 }}>
                {DOC_TYPES.slice(0, 3).map((type) => (
                  <button key={type} className="btn pri sm" onClick={() => setCreateType(type)}>
                    Generate {type}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {createType ? (
        <NewDocumentModal
          type={createType}
          projectId={bundle.project.id}
          workOrders={bundle.workOrders.map((w) => ({ id: w.id, label: `${w.number} · ${titleCase(w.category)}` }))}
          onClose={() => setCreateType(null)}
          onCreated={() => {
            setCreateType(null)
            onReload?.()
          }}
        />
      ) : null}
    </>
  )
}

/** Buat dokumen (MSA/FAB/BAST/QUO/PO): nomor dibuat otomatis, status draft. */
function NewDocumentModal({
  type,
  projectId,
  workOrders,
  onClose,
  onCreated,
}: {
  type: string
  projectId: string
  workOrders: { id: string; label: string }[]
  onClose: () => void
  onCreated: () => void
}) {
  const { toast } = useUI()
  const withWorkOrder = type === 'BAST' || type === 'FAB'
  return (
    <div className="ov show" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true">
        <FormModal
          title={`Generate ${type} — ${DOC_HINT[type] || type}`}
          fields={[
            ...(withWorkOrder
              ? [{ name: 'workOrderId', label: 'Work order', type: 'select' as const, full: true, options: [{ value: '', label: '— Tanpa work order —' }, ...workOrders.map((w) => ({ value: w.id, label: w.label }))] }]
              : []),
            { name: 'note', label: 'Catatan', type: 'textarea' as const, full: true, required: false },
          ]}
          submitLabel={`Generate ${type}`}
          onSubmit={async (values) => {
            const result = await api.post<{ number: string }>('/api/documents/create', {
              type,
              projectId,
              workOrderId: values.workOrderId || null,
              note: values.note || undefined,
            })
            toast('Dokumen dibuat', 'ok', result.number)
            onCreated()
          }}
          onClose={onClose}
        />
      </div>
    </div>
  )
}

export function SurveyTab({ bundle }: { bundle: Bundle }) {
  if (!bundle.surveys.length) return <Card><div className="empty"><b>Belum ada survey</b><div>Buat survey dari menu Database → Survey.</div></div></Card>
  return (
    <Card title="Survey" np>
      <table className="t">
        <thead>
          <tr>
            <th>Nomor</th>
            <th>Surveyor</th>
            <th>Tanggal</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {bundle.surveys.map((s) => (
            <tr key={s.id}>
              <td><b>{s.number}</b></td>
              <td>{s.surveyor || '—'}</td>
              <td className="nw">{fmtDate(s.date)}</td>
              <td><StatusBadge status={s.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export function WorkOrdersTab({ bundle }: { bundle: Bundle }) {
  const [open, setOpen] = useState<string | null>(null)
  const list = (
    <Card title={`${bundle.workOrders.length} work order`} np action={<span className="mu hide-sm">Klik WO untuk melihat task</span>}>
      {bundle.workOrders.length ? (
        <table className="t mtable rows-card">
          <thead>
            <tr>
              <th>No. WO</th>
              <th>Kategori</th>
              <th>Status</th>
              <th>Tanggal</th>
            </tr>
          </thead>
          <tbody>
            {bundle.workOrders.map((wo) => (
              <tr key={wo.id} style={{ cursor: 'pointer' }} onClick={() => setOpen(wo.id)}>
                <td>
                  <b>{wo.number}</b>
                </td>
                <td>{titleCase(wo.category)}</td>
                <td>
                  <StatusBadge status={wo.statusId} />
                </td>
                <td className="nw">{fmtDate(wo.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty">
          <b>Belum ada work order</b>
          <div>Buat work order baru untuk project ini.</div>
        </div>
      )}
    </Card>
  )

  return (
    <>
      <div className="grid g12">
        <div className="s8">{list}</div>
        <div className="s4">
          <SurveyPanel bundle={bundle} />
        </div>
      </div>
      {open ? <WorkOrderPopup id={open} onClose={() => setOpen(null)} /> : null}
    </>
  )
}

/** Survey ringkas di samping daftar work order. */
export function SurveyPanel({ bundle }: { bundle: Bundle }) {
  return (
    <Card title="Survey" np action={<span className="badge b-gray">{bundle.surveys.length}</span>}>
      {bundle.surveys.length ? (
        bundle.surveys.map((survey) => (
          <div className="srow" key={survey.id} style={{ padding: '10px 16px' }}>
            <div>
              <b>{survey.number}</b>
              <small>
                {survey.surveyor || '—'} · {fmtDate(survey.date)}
              </small>
            </div>
            <StatusBadge status={survey.status} />
          </div>
        ))
      ) : (
        <div className="mu" style={{ padding: 16 }}>
          Belum ada survey untuk project ini.
        </div>
      )}
    </Card>
  )
}

export function AssetsTab({ bundle }: { bundle: Bundle }) {
  if (!bundle.assets.length) return <Card><div className="empty"><b>Belum ada aset</b><div>Aset yang terpasang pada delivery project ini akan muncul di sini.</div></div></Card>
  return (
    <Card title="Aset" np>
      <table className="t">
        <thead>
          <tr>
            <th>Kode</th>
            <th>Nama</th>
            <th>Kategori</th>
            <th>Pemegang</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {bundle.assets.map((a) => (
            <tr key={a.id}>
              <td><b>{a.code}</b></td>
              <td>{a.name}</td>
              <td>{a.category}</td>
              <td>{a.holder || '—'}</td>
              <td><StatusBadge status={a.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export function ApprovalsTab({ bundle }: { bundle: Bundle }) {
  if (!bundle.approvals.length) return <Card><div className="empty"><b>Tidak ada approval</b><div>Project ini tidak memiliki permintaan approval.</div></div></Card>
  return (
    <Card title="Approval" np>
      {bundle.approvals.map((a) => (
        <div key={a.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--sub)' }}>
          <div className="row">
            <span className="sp">{a.title}</span>
            <StatusBadge status={a.status} />
          </div>
          <div className="mu" style={{ fontSize: 12 }}>{fmtDate(a.date)}</div>
          <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            {a.steps.map((s, i) => (
              <span key={i} className={`badge b-${s.status === 'approved' ? 'green' : s.status === 'rejected' ? 'red' : 'gray'}`}>
                {i + 1}. {s.name} · {s.status}
              </span>
            ))}
          </div>
        </div>
      ))}
    </Card>
  )
}

export function ActivityTab({ bundle }: { bundle: Bundle }) {
  if (!bundle.activities.length) return <Card><div className="empty"><b>Belum ada aktivitas</b><div>Aktivitas akan tercatat otomatis.</div></div></Card>
  return (
    <Card title="Aktivitas">
      <div className="tl">
        {bundle.activities.map((a) => (
          <div key={a.id} className="tli">
            <div>
              <b>{a.user}</b> {a.detail}
            </div>
            <small>{new Date(a.at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ------------------------------ Priority editor ------------------------------ */

export function PrioritySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select className="inp" value={value} onChange={(e) => onChange(e.target.value)} style={{ height: 26, fontSize: 12 }}>
      {['Critical', 'High', 'Medium', 'Low'].map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </select>
  )
}

export { KeyValue }
