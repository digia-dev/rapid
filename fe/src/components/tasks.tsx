'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, LayoutGrid, List, Plus, RefreshCw, Search } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { WorkOrderPopup } from '@/components/work-order-popup'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Badge, Card, Empty, PageHeader, PriorityBadge, StatusBadge, Tabs } from '@/components/atoms'
import type { TaskRow } from '@/lib/types'
import { can, fmtDate, teamName, TASK_STATUS_LABEL } from '@/lib/format'

/** Divisi standar yang selalu punya kolom di papan. */
const BASE_TEAMS = ['TEK', 'KOM', 'INF', 'OPS']

export function TasksView({ mode }: { mode: 'all' | 'board' | 'mine' }) {
  const router = useRouter()
  const { user } = useAuth()
  const { toast } = useUI()
  const [q, setQ] = useState('')
  const [team, setTeam] = useState('')
  const [status, setStatus] = useState('')
  const [assignee, setAssignee] = useState('')
  const [overdue, setOverdue] = useState(false)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ rows: TaskRow[]; total: number; page: number; pages: number; size: number; summary: Record<string, number>; byDivision: { id: string; total: number; done: number; progress: number }[] } | null>(null)
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [view, setView] = useState<'table' | 'board'>(mode === 'board' ? 'board' : 'table')
  const [woOpen, setWo] = useState<string | null>(null)
  const canManage = can(user?.role, 'Task', 'update')

  const load = () => {
    api
      .get<NonNullable<typeof data>>(`/api/tasks${qs({ q, team, status, assignee, overdue: overdue ? 1 : undefined, mine: mode === 'mine' ? 1 : undefined, page, size: view === 'board' ? 200 : 15 })}`)
      .then(setData)
      .catch(() => setData(null))
  }

  useEffect(() => {
    const timer = setTimeout(load, 200)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, team, status, assignee, overdue, page, mode, view])

  useEffect(() => {
    api
      .get<{ users: { id: string; name: string }[] }>('/api/options')
      .then((d) => setUsers(d.users))
      .catch(() => setUsers([]))
  }, [])

  const change = async (task: TaskRow, patch: Record<string, unknown>) => {
    try {
      await api.patch(`/api/tasks/${task.id}`, patch)
      toast('Task diperbarui', 'ok', task.title)
      load()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memperbarui task', 'err')
    }
  }

  const title = mode === 'mine' ? 'Task Saya' : mode === 'board' ? 'Board Divisi' : 'Semua Task'
  // Divisi bawaan plus divisi lain yang benar-benar dipakai task (mis. Umum/GEN) agar tidak ada task tersembunyi.
  const extraTeams = (data?.byDivision || []).map((d) => d.id).filter((id) => !BASE_TEAMS.includes(id))
  const boardTeams = [...BASE_TEAMS, ...extraTeams]

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Task divisi TEK (teknik), KOM (komersial), INF (infrastruktur), dan OPS (operasional) untuk setiap work order."
        actions={
          <>
            <div className="seg">
              <button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>
                <List size={14} /> List
              </button>
              <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>
                <LayoutGrid size={14} /> Board
              </button>
            </div>
            <button className="btn hide-mobile" onClick={load}>
              <RefreshCw size={16} /> Muat ulang
            </button>
            <Link className="btn pri" href="/project/workorders?new=1">
              <Plus size={16} /> Work Order
            </Link>
          </>
        }
      />
      <Tabs
        items={[
          { key: 'all', label: 'Semua Task' },
          { key: 'board', label: 'Board Divisi' },
          { key: 'mine', label: 'Task Saya' },
        ]}
        current={mode}
        href={(key) => (key === 'board' ? '/project/board' : key === 'mine' ? '/project/mywork' : '/project/workorders')}
      />
      {data ? (
        <div className="grid g5 mb" style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 16 }}>
          {[
            { label: 'Total Task', value: data.summary.total, color: '#0C66E4' },
            { label: 'To Do', value: data.summary.todo, color: '#8590A2' },
            { label: 'In Progress', value: data.summary.progress, color: '#0C66E4' },
            { label: 'Done', value: data.summary.done, color: '#22A06B' },
            { label: 'Overdue', value: data.summary.overdue, color: '#C9372C' },
          ].map((c) => (
            <div className="kpi" key={c.label}>
              <div className="top">
                <span>{c.label}</span>
                <span className="ico" style={{ background: `${c.color}22`, color: c.color }}>
                  <span style={{ width: 8, height: 8, borderRadius: 4, background: c.color, display: 'block' }} />
                </span>
              </div>
              <div className="n">{c.value}</div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="tb">
        <input className="inp q" placeholder="Cari task, nomor, WO…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <select className="inp" value={team} onChange={(e) => { setTeam(e.target.value); setPage(1) }}>
          <option value="">Divisi: Semua</option>
          {boardTeams.map((t) => (
            <option key={t} value={t}>
              {t} — {teamName(t)}
            </option>
          ))}
        </select>
        <select className="inp" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">Status: Semua</option>
          {Object.entries(TASK_STATUS_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select className="inp" value={assignee} onChange={(e) => { setAssignee(e.target.value); setPage(1) }}>
          <option value="">PIC: Semua</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <label className="chk" style={{ padding: '0 4px' }}>
          <input type="checkbox" checked={overdue} onChange={(e) => { setOverdue(e.target.checked); setPage(1) }} /> <span>Overdue</span>
        </label>
        <span className="sp" />
        <button className="btn" onClick={() => { setQ(''); setTeam(''); setStatus(''); setAssignee(''); setOverdue(false); setPage(1) }}>
          Reset
        </button>
      </div>
      {!data ? (
        <div className="sk" style={{ height: 220 }} />
      ) : data.rows.length === 0 ? (
        <Card>
          <Empty title="Tidak ada task" desc="Coba ubah filter atau kata kunci." icon={Search} />
        </Card>
      ) : view === 'board' ? (
        <div className="kb">
          {boardTeams.map((t) => {
            const list = data.rows.filter((r) => r.teamId === t)
            return (
              <div className="kc" key={t}>
                <h4>
                  <span>{teamName(t)}</span>
                  <span>{list.length}</span>
                </h4>
                {list.length ? (
                  list.map((task) => (
                    <div key={task.id} className="kcard" onClick={() => setWo(task.workOrderId)} style={{ cursor: 'pointer' }}>
                      <span className="ti">{task.title}</span>
                      <div className="mu" style={{ fontSize: 12 }}>
                        {task.customerName} · {task.workOrderNumber}
                      </div>
                      <div style={{ marginTop: 2 }}>
                        <span className="code-chip muted">{task.number || task.id}</span>
                      </div>
                      <div className="ft">
                        <PriorityBadge priority={task.priority} />
                        <span className="sp" />
                        <span className={task.overdue ? 'dn' : ''}>{task.dueDate ? fmtDate(task.dueDate) : '—'}</span>
                        {task.assignee ? <span className="mu">{task.assignee.name}</span> : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="mu" style={{ padding: 10, textAlign: 'center', fontSize: 12 }}>
                    Tidak ada task
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="tw">
          <table className="t mtable">
            <thead>
              <tr>
                <th>Task</th>
                <th>Work Order</th>
                <th>Pelanggan</th>
                <th>Divisi</th>
                <th>PIC</th>
                <th>Prioritas</th>
                <th>Tenggat</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((task) => (
                <tr key={task.id} onClick={() => setWo(task.workOrderId)} style={{ cursor: 'pointer' }}>
                  <td>
                    <b>{task.title}</b>
                    <div style={{ marginTop: 2 }}>
                      <span className="code-chip muted">{task.number || task.id}</span>
                    </div>
                  </td>
                  <td className="nw">
                    <button type="button" className="lnk" onClick={(e) => { e.stopPropagation(); setWo(task.workOrderId) }}>
                      {task.workOrderNumber}
                    </button>
                  </td>
                  <td>{task.customerName}</td>
                  <td>
                    <Badge label={task.teamId} color="blue" />
                  </td>
                  <td>{task.assignee?.name || <span className="mu">—</span>}</td>
                  <td>
                    <PriorityBadge priority={task.priority} />
                  </td>
                  <td className={`nw ${task.overdue ? 'dn fw' : ''}`}>{fmtDate(task.dueDate)}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {canManage || task.assignee?.id === user?.id ? (
                      <select className="inp" style={{ height: 26, fontSize: 12 }} value={task.status} onChange={(e) => change(task, { status: e.target.value })}>
                        {Object.entries(TASK_STATUS_LABEL).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <StatusBadge status={task.status} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pg">
            <span>
              Menampilkan {data.total ? (data.page - 1) * data.size + 1 : 0}–{Math.min(data.total, data.page * data.size)} dari {data.total}
            </span>
            <div className="pgs">
              <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={12} />
              </button>
              {Array.from({ length: data.pages }, (_, i) => i + 1)
                .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 7)
                .map((p) => (
                  <button key={p} className={`btn sm ${p === page ? 'pri' : ''}`} onClick={() => setPage(p)}>
                    {p}
                  </button>
                ))}
              <button className="btn sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
                <ChevronRight size={12} />
              </button>
            </div>
          </div>
        </div>
      )}
      {data ? (
        <div className="grid g4" style={{ marginTop: 16 }}>
          {data.byDivision
            .filter((d) => d.id !== 'GEN')
            .map((d) => (
              <div className="card" key={d.id}>
                <div className="cb">
                  <div className="row">
                    <b>{teamName(d.id)}</b>
                    <span className="sp" />
                    <Badge label={d.id} color="blue" />
                  </div>
                  <div className="mu" style={{ margin: '6px 0' }}>
                    {d.done}/{d.total} task selesai
                  </div>
                  <div className="prog">
                    <div className="bar">
                      <i className={monotone(d.total, d.done) ? 'ok' : ''} style={{ width: `${d.total ? Math.round((d.done / d.total) * 100) : 0}%` }} />
                    </div>
                    <span>{d.total ? Math.round((d.done / d.total) * 100) : 0}%</span>
                  </div>
                </div>
              </div>
            ))}
        </div>
      ) : null}
      {woOpen ? <WorkOrderPopup id={woOpen} onClose={() => setWo(null)} /> : null}
    </>
  )
}

function monotone(total: number, done: number) {
  return total > 0 && total === done
}

void useMemo
