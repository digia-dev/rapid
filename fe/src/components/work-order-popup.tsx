'use client'

import { useMemo, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { Badge, Card, Empty, PageSkeleton, PriorityBadge, StatusBadge } from '@/components/atoms'
import { TaskModal } from '@/components/task-modal'
import { NewTaskModal, useWoDetail, type WoDetail } from '@/components/work-order-detail'
import { fmtDate, teamName, TASK_STATUS_LABEL, titleCase } from '@/lib/format'

/**
 * Popup Work Order — hanya Task Divisi.
 * Klik task → detail task. Tombol "Tambah Task" membuat task divisi untuk WO ini.
 */

type WoTask = WoDetail['tasks'][number]

const BOARDS = ['TEK', 'KOM', 'INF', 'OPS', 'GEN']
const STATUSES = ['todo', 'progress', 'in_review', 'blocked', 'done']

export function WorkOrderPopup({ id, onClose }: { id: string; onClose: () => void }) {
  const [reloadKey, setReloadKey] = useState(0)
  const { wo, error } = useWoDetail(id, reloadKey)
  const [team, setTeam] = useState('')
  const [status, setStatus] = useState('')
  const [openTask, setOpenTask] = useState<string | null>(null)
  const [addTask, setAddTask] = useState(false)

  const tasks = useMemo(() => {
    const rows: WoTask[] = wo?.tasks || []
    return rows.filter((task) => (!team || task.teamId === team) && (!status || task.status === status))
  }, [wo, team, status])

  return (
    <div className="ov full show" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true" aria-label="Task divisi work order">
        <div className="modal-form">
          <div className="mh">
            <div style={{ minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 8, marginBottom: 4 }}>
                <span className="code-chip wo">{wo?.number || id}</span>
                {wo ? <StatusBadge status={wo.status.id} label={wo.status.name} /> : null}
                {wo ? <Badge label={titleCase(wo.category)} color="blue" /> : null}
                {wo?.overdue ? <Badge label="Terlambat" color="red" /> : null}
              </div>
              <h3 style={{ margin: 0 }}>{wo ? `${wo.customer.name} · ${wo.serviceName}` : 'Memuat work order…'}</h3>
              {wo ? (
                <div className="mu" style={{ fontSize: 12.5, marginTop: 2 }}>
                  Order {fmtDate(wo.date)} · Tenggat <span className={wo.overdue ? 'dn fw' : ''}>{fmtDate(wo.dueDate)}</span>
                  {' · '}Project {wo.project.code}
                </div>
              ) : null}
            </div>
            <button className="ib" onClick={onClose} aria-label="Tutup">
              ×
            </button>
          </div>

          <div className="mbd">
            {error ? (
              <Card>
                <Empty title="Gagal memuat work order" desc={error} />
              </Card>
            ) : !wo ? (
              <PageSkeleton />
            ) : (
              <>
                <div className="tb">
                  <select className="inp" value={team} onChange={(event) => setTeam(event.target.value)} aria-label="Filter divisi">
                    <option value="">Divisi: Semua</option>
                    {BOARDS.map((name) => (
                      <option key={name} value={name}>
                        {name} — {teamName(name)}
                      </option>
                    ))}
                  </select>
                  <select className="inp" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter status">
                    <option value="">Status: Semua</option>
                    {STATUSES.map((name) => (
                      <option key={name} value={name}>
                        {TASK_STATUS_LABEL[name] || name}
                      </option>
                    ))}
                  </select>
                  <span className="sp" />
                  <button className="btn hide-mobile" onClick={() => setReloadKey((key) => key + 1)} aria-label="Muat ulang">
                    <RefreshCw size={16} />
                  </button>
                  <button className="btn pri" onClick={() => setAddTask(true)}>
                    <Plus size={16} /> Tambah Task
                  </button>
                </div>

                {!tasks.length ? (
                  <Empty title={wo.tasks.length ? 'Tidak ada task pada filter ini' : 'Belum ada task'} desc="Tambahkan task divisi TEK/KOM/INF/OPS untuk work order ini.">
                    <button className="btn pri" onClick={() => setAddTask(true)}>
                      <Plus size={16} /> Tambah Task
                    </button>
                  </Empty>
                ) : (
                  <div className="tw">
                    <table className="t rows-card">
                      <thead>
                        <tr>
                          <th>Task</th>
                          <th>Divisi</th>
                          <th>PIC</th>
                          <th>Prioritas</th>
                          <th>Tenggat</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.map((task) => (
                          <tr key={task.id} style={{ cursor: 'pointer' }} onClick={() => setOpenTask(task.id)}>
                            <td>
                              <b>{task.title}</b>
                              <div className="mu">{task.number || task.id}</div>
                            </td>
                            <td>
                              <Badge label={task.teamId} color="blue" />
                            </td>
                            <td>{task.assignee?.name || <span className="mu">—</span>}</td>
                            <td>
                              <PriorityBadge priority={task.priority} />
                            </td>
                            <td className="nw">{fmtDate(task.dueDate)}</td>
                            <td>
                              <StatusBadge status={task.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="mf">
            <button className="btn pri" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>
      </div>

      <div className="ov-stack">
        {openTask ? <TaskModal id={openTask} onClose={() => setOpenTask(null)} onChange={() => setReloadKey((key) => key + 1)} /> : null}
        {addTask && wo ? (
          <NewTaskModal
            wo={wo}
            onClose={() => setAddTask(false)}
            onCreated={() => {
              setAddTask(false)
              setReloadKey((key) => key + 1)
            }}
          />
        ) : null}
      </div>
    </div>
  )
}
