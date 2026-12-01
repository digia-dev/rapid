'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Badge, StatusBadge } from '@/components/atoms'
import { PriorityBadge } from '@/components/atoms'
import { fmtDate, TASK_STATUS_LABEL } from '@/lib/format'
import { WorkOrderPopup } from '@/components/work-order-popup'

type TaskDetail = {
  id: string
  number: string | null
  title: string
  description: string | null
  status: string
  priority: string
  teamId: string
  teamName: string
  assignee: { id: string; name: string } | null
  workOrderId: string
  workOrderNumber: string
  projectId: string
  contactDate: string | null
  dueDate: string | null
  evidence: string | null
}

const TEAMS = ['TEK', 'KOM', 'INF', 'OPS']

/** Slide detail Task dari kanan — pola drawer di index.html. */
export function TaskDrawer({ id, onClose, onChange }: { id: string; onClose: () => void; onChange?: () => void }) {
  const { toast } = useUI()
  const [task, setTask] = useState<TaskDetail | null>(null)
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [openWo, setOpenWo] = useState<string | null>(null)

  const load = () => {
    api
      .get<{ rows: TaskDetail[] }>(`/api/tasks?size=1&id=${encodeURIComponent(id)}`)
      .then((d) => setTask(d.rows[0] || null))
      .catch(() => setTask(null))
  }

  useEffect(() => {
    load()
    api
      .get<{ users: { id: string; name: string }[] }>('/api/options')
      .then((d) => setUsers(d.users))
      .catch(() => setUsers([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const update = async (patch: Record<string, string>) => {
    try {
      await api.patch(`/api/tasks/${id}`, patch)
      toast('Task diperbarui', 'ok')
      load()
      onChange?.()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal memperbarui task', 'err')
    }
  }

  return (
    <div className="ov dr show" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true">
        <div className="mh">
          <div>
            <span className="mu fw">{task?.number || id}</span>
            <h3>{task?.title || 'Memuat…'}</h3>
          </div>
          <button className="ib" onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </div>
        <div className="mbd">
          {!task ? (
            <div className="note">Task tidak ditemukan.</div>
          ) : (
            <>
              <div className="grid g2 mb">
                <div className="fld">
                  <label>Status</label>
                  <select className="fi" value={task.status} onChange={(e) => update({ status: e.target.value })}>
                    {['todo', 'progress', 'in_review', 'done'].map((s) => (
                      <option key={s} value={s}>
                        {TASK_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label>PIC</label>
                  <select className="fi" value={task.assignee?.id || ''} onChange={(e) => update({ assigneeId: e.target.value })}>
                    <option value="">— Belum ditugaskan —</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label>Divisi</label>
                  <select className="fi" value={task.teamId} onChange={(e) => update({ teamId: e.target.value })}>
                    {TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label>Tenggat</label>
                  <input className="fi" type="date" value={task.dueDate || ''} onChange={(e) => update({ dueDate: e.target.value })} />
                </div>
                <div className="fld">
                  <label>Prioritas</label>
                  <select className="fi" value={task.priority} onChange={(e) => update({ priority: e.target.value })}>
                    {['Critical', 'High', 'Medium', 'Low'].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label>Work order</label>
                  <button
                    type="button"
                    className="fi row"
                    style={{ display: 'flex', alignItems: 'center', textAlign: 'left' }}
                    onClick={() => task.workOrderId && setOpenWo(task.workOrderId)}
                  >
                    {task.workOrderNumber}
                  </button>
                </div>
              </div>
              <div className="row" style={{ gap: 6, marginBottom: 10 }}>
                <StatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
                <Badge label={task.teamId} color="blue" />
              </div>
              {task.description ? <p style={{ marginTop: 0 }}>{task.description}</p> : <p className="mu">Tidak ada deskripsi.</p>}
              <dl className="dl">
                <dt>Mulai</dt>
                <dd>{fmtDate(task.contactDate)}</dd>
                <dt>Tenggat</dt>
                <dd>{fmtDate(task.dueDate)}</dd>
                <dt>Bukti</dt>
                <dd>{task.evidence || '—'}</dd>
              </dl>
            </>
          )}
        </div>
        <div className="mf">
          <button className="btn" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>
      {openWo ? <WorkOrderPopup id={openWo} onClose={() => setOpenWo(null)} /> : null}
    </div>
  )
}
