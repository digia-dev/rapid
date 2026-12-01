'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Avatar, Badge, StatusBadge } from '@/components/atoms'
import { PriorityBadge } from '@/components/atoms'
import { fmtDate, fmtDateTime, TASK_STATUS_LABEL, teamName } from '@/lib/format'
import { EvidenceUploader } from '@/components/evidence-uploader'

type ChecklistItem = { id: string; text: string; done: boolean }
type SubTask = { id: string; title: string; status: string; statusLabel: string; teamId: string; teamName: string; assignee: string | null }
type CommentRow = { id: string; body: string; author: string; authorId: string; at: string }
type AttachmentRow = { id: string; name: string; url: string | null; kind: 'image' | 'file'; at: string }
type HistoryRow = { id: string; user: string; detail: string; at: string }

type TaskDetail = {
  id: string
  number: string | null
  title: string
  description: string | null
  status: string
  statusLabel: string
  priority: string
  teamId: string
  teamName: string
  assignee: { id: string; name: string } | null
  creator: string | null
  start: string | null
  due: string | null
  evidence: string | null
  createdAt: string
  updatedAt: string
  workOrder: { id: string; number: string; category: string }
  project: { id: string; code: string; customer: string }
  checklist: ChecklistItem[]
  subtasks: SubTask[]
  comments: CommentRow[]
  attachments: AttachmentRow[]
  history: HistoryRow[]
}

const TEAMS = ['TEK', 'KOM', 'INF', 'OPS']

/** Modal detail task: komentar, evidence (catatan + foto), checklist, lampiran, riwayat. Ramah mobile. */
export function TaskModal({ id, onClose, onChange }: { id: string; onClose: () => void; onChange?: () => void }) {
  const { toast } = useUI()
  const [task, setTask] = useState<TaskDetail | null>(null)
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [comment, setComment] = useState('')
  const [newCheck, setNewCheck] = useState('')
  const [evidence, setEvidence] = useState('')
  const [tab, setTab] = useState<'main' | 'comments' | 'history'>('main')

  const load = useCallback(() => {
    api
      .get<TaskDetail>(`/api/tasks/${id}/detail`)
      .then((d) => {
        setTask(d)
        setEvidence(d.evidence || '')
      })
      .catch(() => setTask(null))
  }, [id])

  useEffect(() => {
    load()
    api
      .get<{ users: { id: string; name: string }[] }>('/api/options')
      .then((d) => setUsers(d.users))
      .catch(() => setUsers([]))
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const patch = async (body: Record<string, unknown>, label?: string) => {
    try {
      await api.patch(`/api/tasks/${id}/detail`, body)
      if (label) toast(label, 'ok')
      onChange?.()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal memperbarui task', 'err')
    }
    load()
  }

  const addComment = async () => {
    if (!comment.trim()) return
    try {
      await api.post(`/api/tasks/${id}/comments`, { comment })
      setComment('')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Gagal menambah komentar', 'err')
    }
    load()
    onChange?.()
  }

  return (
    <div className="ov full show" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true">
        <div className="modal-form">
          <div className="mh">
            <div style={{ minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 8, marginBottom: 4 }}>
                <span className="mu fw">{task?.number || id}</span>
                {task ? <StatusBadge status={task.status} label={task.statusLabel} /> : null}
                {task ? <PriorityBadge priority={task.priority} /> : null}
                {task ? <Badge label={`${task.teamId} · ${task.teamName}`} color="blue" /> : null}
              </div>
              <h3 style={{ margin: 0 }}>{task?.title || 'Memuat task…'}</h3>
              {task ? (
                <div className="mu" style={{ fontSize: 12 }}>
                  {task.project.code} · {task.project.customer} · WO <b>{task.workOrder.number}</b> · dibuat {task.creator || '—'}
                </div>
              ) : null}
            </div>
            <button className="ib" onClick={onClose} aria-label="Tutup">
              ×
            </button>
          </div>

          {!task ? (
            <div className="mbd"><div className="note">Task tidak ditemukan.</div></div>
          ) : (
            <div className="mbd">
              <div className="tabs-mini">
                <button className={tab === 'main' ? 'on' : ''} onClick={() => setTab('main')}>Detail</button>
                <button className={tab === 'comments' ? 'on' : ''} onClick={() => setTab('comments')}>Komentar<span data-count>{task.comments.length ? ` (${task.comments.length})` : ''}</span></button>
                <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>Riwayat</button>
              </div>

              {tab === 'main' ? (
                <div className="task-layout">
                  <div>
                    <div className="grid g2" style={{ gap: 12 }}>
                      <div className="fld">
                        <label>Status</label>
                        <select className="fi" value={task.status} onChange={(e) => patch({ status: e.target.value }, `Status → ${TASK_STATUS_LABEL[e.target.value]}`)}>
                          {['todo', 'progress', 'in_review', 'done', 'blocked'].map((s) => (
                            <option key={s} value={s}>{TASK_STATUS_LABEL[s] || s}</option>
                          ))}
                        </select>
                      </div>
                      <div className="fld">
                        <label>PIC</label>
                        <select className="fi" value={task.assignee?.id || ''} onChange={(e) => patch({ assigneeId: e.target.value }, 'PIC diperbarui')}>
                          <option value="">— Belum ditugaskan —</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="fld">
                        <label>Divisi</label>
                        <select className="fi" value={task.teamId} onChange={(e) => patch({ teamId: e.target.value }, `Divisi → ${teamName(e.target.value)}`)}>
                          {TEAMS.map((t) => (
                            <option key={t} value={t}>{t} — {teamName(t)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="fld">
                        <label>Prioritas</label>
                        <select className="fi" value={task.priority} onChange={(e) => patch({ priority: e.target.value }, `Prioritas → ${e.target.value}`)}>
                          {['Critical', 'High', 'Medium', 'Low'].map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>
                      <div className="fld">
                        <label>Mulai</label>
                        <input className="fi" type="date" value={task.start || ''} disabled />
                      </div>
                      <div className="fld">
                        <label>Tenggat</label>
                        <input className="fi" type="date" value={task.due || ''} onChange={(e) => patch({ dueDate: e.target.value }, 'Tenggat diperbarui')} />
                      </div>
                    </div>

                    <div className="fld" style={{ marginTop: 12 }}>
                      <label>Judul task</label>
                      <input
                        className="fi"
                        defaultValue={task.title}
                        onBlur={(e) => e.target.value !== task.title && patch({ title: e.target.value }, 'Judul diperbarui')}
                      />
                    </div>

                    <h4 style={{ margin: '16px 0 6px' }}>
                      Checklist ({task.checklist.filter((c) => c.done).length}/{task.checklist.length})
                    </h4>
                    {task.checklist.map((c) => (
                      <div className={`chk-row ${c.done ? 'done' : ''}`} key={c.id}>
                        <input type="checkbox" checked={c.done} onChange={() => patch({ checklistAction: 'toggle', itemId: c.id })} />
                        <span style={{ flex: 1 }}>{c.text}</span>
                        <button className="btn sm gh hide-mobile" onClick={() => patch({ checklistAction: 'delete', itemId: c.id })}>Hapus</button>
                      </div>
                    ))}
                    {!task.checklist.length ? <div className="mu">Belum ada checklist.</div> : null}
                    <div className="row" style={{ marginTop: 6 }}>
                      <input className="fi sp" placeholder="Tambah item checklist…" value={newCheck} onChange={(e) => setNewCheck(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newCheck.trim()) { patch({ checklistAction: 'add', text: newCheck }); setNewCheck('') } }} />
                      <button className="btn" onClick={() => { if (newCheck.trim()) { patch({ checklistAction: 'add', text: newCheck }); setNewCheck('') } }}>Tambah</button>
                    </div>

                    <h4 style={{ margin: '18px 0 6px' }}>Evidence / bukti pekerjaan</h4>
                    <textarea className="fi" rows={3} placeholder="Catatan bukti: hasil test, Rx/Tx, koordinat…" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
                    <div className="row" style={{ marginTop: 6 }}>
                      <button className="btn pri" onClick={() => patch({ evidence }, 'Evidence disimpan')}>Simpan catatan</button>
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <EvidenceUploader taskId={task.id} onUploaded={load} onError={(message) => toast(message, 'err')} />
                    </div>
                  </div>

                  <div className="side">
                    <div className="card">
                      <div className="ch"><h3>Deskripsi</h3></div>
                      <div className="cb">
                        <p style={{ marginTop: 0 }}>{task.description || 'Tidak ada deskripsi.'}</p>
                        <dl className="dl" style={{ marginTop: 8 }}>
                          <dt>Mulai</dt>
                          <dd>{fmtDate(task.start)}</dd>
                          <dt>Tenggat</dt>
                          <dd>{fmtDate(task.due)}</dd>
                          <dt>Dibuat</dt>
                          <dd>{fmtDateTime(task.createdAt)}</dd>
                          <dt>Diubah</dt>
                          <dd>{fmtDateTime(task.updatedAt)}</dd>
                        </dl>
                      </div>
                    </div>
                    <div className="card">
                      <div className="ch"><h3>Lampiran ({task.attachments.length})</h3></div>
                      <div className="cb">
                        {task.attachments.length ? (
                          <div className="att-grid">
                            {task.attachments.map((a) => (
                              <a key={a.id} className="att" href={a.url || '#'} target={a.url ? '_blank' : undefined} rel="noreferrer">
                                {a.kind === 'image' && a.url ? <img src={a.url} alt={a.name} /> : <span className="att-file">FILE</span>}
                                <small>{a.name}</small>
                              </a>
                            ))}
                          </div>
                        ) : (
                          <div className="mu">Belum ada lampiran.</div>
                        )}
                      </div>
                    </div>
                    <div className="card">
                      <div className="ch"><h3>Komentar terakhir</h3></div>
                      <div className="cb">
                        {task.comments.slice(-3).map((c) => (
                          <div className="comment" key={c.id}>
                            <Avatar name={c.author} size="s" />
                            <div className="body">
                              <b>{c.author}</b> <span className="mu" style={{ fontSize: 11.5 }}>{fmtDateTime(c.at)}</span>
                              <div>{c.body}</div>
                            </div>
                          </div>
                        ))}
                        {!task.comments.length ? <div className="mu">Belum ada komentar.</div> : null}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {tab === 'comments' ? (
                <div style={{ maxWidth: 860 }}>
                  {task.comments.map((c) => (
                    <div className="comment" key={c.id}>
                      <Avatar name={c.author} size="s" />
                      <div className="body">
                        <b>{c.author}</b> <span className="mu" style={{ fontSize: 11.5 }}>{fmtDateTime(c.at)}</span>
                        <div>{c.body}</div>
                      </div>
                    </div>
                  ))}
                  {!task.comments.length ? <div className="mu">Belum ada komentar. Tulis komentar pertama.</div> : null}
                  <div className="row" style={{ marginTop: 10, alignItems: 'flex-start' }}>
                    <textarea className="fi sp" rows={3} placeholder="Tulis komentar… gunakan @nama untuk menyebut rekan" value={comment} onChange={(e) => setComment(e.target.value)} />
                    <button className="btn pri" disabled={!comment.trim()} onClick={addComment}>Kirim</button>
                  </div>
                </div>
              ) : null}

              {tab === 'history' ? (
                <div className="tl" style={{ maxWidth: 860 }}>
                  {task.history.map((h) => (
                    <div className="tli" key={h.id}>
                      <div><b>{h.user}</b> {h.detail}</div>
                      <small>{fmtDateTime(h.at)}</small>
                    </div>
                  ))}
                  {!task.history.length ? <div className="mu">Belum ada riwayat.</div> : null}
                </div>
              ) : null}
            </div>
          )}

          <div className="mf">
            <button className="btn" onClick={onClose}>Tutup</button>
          </div>
        </div>
      </div>
    </div>
  )
}
