'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Printer, RefreshCw } from 'lucide-react'
import { Badge, Card, Empty, PageHeader, StatusBadge } from '@/components/atoms'
import { PriorityBadge } from '@/components/atoms'
import { useUI } from '@/lib/ui'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { stageLabel, fmtDate } from '@/lib/format'
import {
  ActivityTab,
  ApprovalsTab,
  DocumentsTab,
  ProjectStageStepper,
  TasksTab,
  WorkOrdersTab,
  useProjectBundle,
  type Bundle,
} from '@/components/project-tabs'
import { TaskModal } from '@/components/task-modal'
import { WorkOrderPopup } from '@/components/work-order-popup'

const STAGE_LIST = [
  'Request Received', 'Data Verification', 'Survey', 'Survey Review', 'Feasibility Review',
  'Document Preparation', 'Approval', 'Work Order', 'Scheduling', 'Execution', 'Verification', 'BAST', 'Completed',
]

export const PTABS = [
  { key: 'overview', label: 'Ringkasan' },
  { key: 'workorders', label: 'Work Order' },
  { key: 'tasks', label: 'Task' },
  { key: 'documents', label: 'Dokumen' },
  { key: 'approvals', label: 'Approval' },
  { key: 'activity', label: 'Aktivitas' },
]

function ProjectSkeleton() {
  return (
    <>
      <div className="ph">
        <div>
          <div className="sk" style={{ height: 28, maxWidth: 360 }} />
          <div style={{ height: 8 }} />
          <div className="sk" style={{ height: 14, maxWidth: 480 }} />
        </div>
      </div>
      <div className="sk" style={{ height: 38, marginBottom: 16 }} />
      <div className="sk" style={{ height: 150, marginBottom: 16 }} />
      <div className="sk" style={{ height: 240 }} />
    </>
  )
}

/** Halaman detail project — 6 tab (Ringkasan, WO, Task, Dokumen, Approval, Aktivitas). */
export function ProjectPageView({ id, tab }: { id: string; tab: string }) {
  const { data, error, reload } = useProjectBundle(id)
  if (error) return <Card><Empty title="Project tidak ditemukan" desc={error} /></Card>
  if (!data) return <ProjectSkeleton />
  return <ProjectContent bundle={data as Bundle} tab={tab} onReload={reload} />
}

function ProjectContent({ bundle: b, tab, onReload: reload }: { bundle: Bundle; tab: string; onReload: () => void }) {
  const { toast, askReason } = useUI()
  const { user } = useAuth()
  const [taskId, setTaskId] = useState<string | null>(null)
  const [woOpen, setWo] = useState<string | null>(null)
  const p = b.project

  const patchProject = async (patch: Record<string, string>) => {
    try {
      await api.patch(`/api/projects/${p.id}`, patch)
      toast(patch.priority ? `Prioritas project → ${patch.priority}` : patch.stage ? `Stage → ${patch.stage}` : patch.status ? `Status → ${patch.status}` : 'Project diperbarui')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal memperbarui project', 'err')
    }
    reload()
  }

  const stageNo = Math.max(1, STAGE_LIST.indexOf(p.stage) + 1)
  return (
    <>
      <div className="ph" style={{ marginBottom: 8 }}>
        <div style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8, marginBottom: 4 }}>
            <span className="code-chip">{p.code}</span>
            <StatusBadge status={p.status} />
            <PriorityBadge priority={p.priority} />
            {p.dueDate ? (
              <span className="mu" style={{ fontSize: 12 }}>
                Target {fmtDate(p.dueDate)}
              </span>
            ) : null}
          </div>
          <h1 style={{ fontSize: 21, letterSpacing: '-.2px' }}>{p.name}</h1>
          <p className="mu" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
            {p.site} · Stage <b style={{ color: 'var(--tx)' }}>{stageLabel(p.stage)}</b> ({stageNo}/13) · WO {p.workOrderDone}/{p.workOrderTotal} · progress {p.progress}%
          </p>
        </div>
        <div className="acts">
          <select className="inp" value={p.priority} onChange={(e) => patchProject({ priority: e.target.value })} title="Prioritas project">
            {['Critical', 'High', 'Medium', 'Low'].map((v) => (
              <option key={v} value={v}>
                Prioritas: {v}
              </option>
            ))}
          </select>
          <select
            className="inp"
            value=""
            onChange={(e) => {
              const stage = e.target.value
              if (!stage) return
              if (stage === 'Completed') askReason('Selesaikan project', () => patchProject({ stage, status: 'completed' }), 'Selesaikan')
              else patchProject({ stage })
            }}
            title="Pindahkan stage"
          >
            <option value="">Pindah stage →</option>
            {STAGE_LIST.map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>
          <Link className="btn" href="/project/workorders?new=1">
            + Work Order
          </Link>
          <button className="btn" onClick={reload} title="Muat ulang" aria-label="Muat ulang">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      <div className="tabs">
        {PTABS.map((t) => (
          <Link key={t.key} href={`/project/detail/${p.id}/${t.key}`} className={t.key === tab ? 'on' : ''}>
            {t.label}
            {t.key === 'tasks' && b.tasks.length ? <span className="mu"> ({b.tasks.length})</span> : null}
            {t.key === 'workorders' && b.workOrders.length ? <span className="mu"> ({b.workOrders.length})</span> : null}
          </Link>
        ))}
      </div>

      {tab === 'overview' ? <OverviewTab bundle={b} onChange={patchProject} onOpenTask={setTaskId} onOpenWorkOrder={setWo} /> : null}
      {tab === 'tasks' ? <TasksTab bundle={b} onReload={reload} onOpenTask={setTaskId} /> : null}
      {tab === 'documents' ? <DocumentsTab bundle={b} onReload={reload} canDelete={['Manager', 'Admin', 'Director'].includes(user?.role || '')} /> : null}
      {tab === 'workorders' ? <WorkOrdersTab bundle={b} /> : null}
      {tab === 'approvals' ? <ApprovalsTab bundle={b} /> : null}
      {tab === 'activity' ? <ActivityTab bundle={b} /> : null}

      {taskId ? <TaskModal id={taskId} onClose={() => setTaskId(null)} onChange={reload} /> : null}
      {woOpen ? <WorkOrderPopup id={woOpen} onClose={() => setWo(null)} /> : null}
    </>
  )
}

function OverviewTab({
  bundle,
  onChange,
  onOpenTask,
  onOpenWorkOrder,
}: {
  bundle: Bundle
  onChange: (patch: Record<string, string>) => void
  onOpenTask: (id: string) => void
  onOpenWorkOrder: (id: string) => void
}) {
  const p = bundle.project
  const done = bundle.tasks.filter((t) => t.status === 'done').length
  return (
    <>
      <Card title="Delivery Pipeline" className="mb">
        <ProjectStageStepper stage={p.stage} />
      </Card>
      <div className="grid g12">
        <div className="s8">
          <div className="grid" style={{ gap: 16 }}>
            <Card title="Ringkasan">
              <dl className="dl">
                <dt>Pelanggan</dt>
                <dd>{p.customer}</dd>
                <dt>Tahap</dt>
                <dd>{stageLabel(p.stage)} · langkah {Math.max(1, STAGE_LIST.indexOf(p.stage) + 1)}/13</dd>
                <dt>Target selesai</dt>
                <dd>{fmtDate(p.dueDate)}</dd>
                <dt>Work order</dt>
                <dd>
                  {p.workOrderDone}/{p.workOrderTotal} selesai
                </dd>
                <dt>Task</dt>
                <dd>
                  {done}/{bundle.tasks.length} selesai
                </dd>
              </dl>
            </Card>
            {bundle.tasks.length ? (
              <Card title="Task terbaru" np action={<Link href={`/project/detail/${p.id}/tasks`}>Semua task →</Link>}>
                <table className="t">
                  <tbody>
                    {bundle.tasks.slice(0, 6).map((t) => (
                      <tr key={t.id}>
                        <td>
                          <button type="button" onClick={() => onOpenTask(t.id)} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', color: 'var(--blue)', font: 'inherit' }}>
                            {t.title}
                          </button>
                        </td>
                        <td>
                          <Badge label={t.teamId} color="blue" />
                        </td>
                        <td className="nw">{fmtDate(t.due)}</td>
                        <td>
                          <StatusBadge status={t.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : null}
            <Card title="Aktivitas" action={<Link href={`/project/detail/${p.id}/activity`}>Semua →</Link>}>
              <div className="tl">
                {bundle.activities.slice(0, 6).map((a) => (
                  <div key={a.id} className="tli">
                    <div>
                      <b>{a.user}</b> {a.detail}
                    </div>
                    <small className="hide-sm">{new Date(a.at).toLocaleString('id-ID')}</small>
                  </div>
                ))}
                {!bundle.activities.length ? <div className="mu">Belum ada aktivitas.</div> : null}
              </div>
            </Card>
          </div>
        </div>
        <div className="s4 side-panel">
          <div className="grid" style={{ gap: 16 }}>
            <Card title="Kelengkapan Dokumen">
              {['QUO', 'PO', 'MSA', 'FAB'].map((type) => {
                const available = bundle.documents.some((d) => d.type === type)
                return (
                  <div key={type} className="srow">
                    <div>{type}</div>
                    {available ? <Badge label="Tersedia" color="green" /> : <Badge label="Belum" color="gray" />}
                  </div>
                )
              })}
            </Card>
            <Card title="Work order" np action={<Link href={`/project/detail/${p.id}/workorders`}>Semua →</Link>}>
              {bundle.workOrders.slice(0, 5).map((w) => (
                <div key={w.id} className="srow" style={{ padding: '8px 16px' }}>
                  <button type="button" className="lnk" onClick={() => onOpenWorkOrder(w.id)}>{w.number}</button>
                  <StatusBadge status={w.statusId} />
                </div>
              ))}
              {!bundle.workOrders.length ? <div className="empty sm">Belum ada work order.</div> : null}
            </Card>
            <Card title="Actions">
              <button className="btn" style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }} onClick={() => onChange({ status: p.status === 'on_hold' ? 'in_progress' : 'on_hold' })}>
                {p.status === 'on_hold' ? 'Lanjutkan project' : 'Tahan project'}
              </button>
              <Link className="btn" style={{ width: '100%', justifyContent: 'center' }} href="/project/board">
                Lihat papan stage
              </Link>
            </Card>
          </div>
        </div>
      </div>
    </>
  )
}
