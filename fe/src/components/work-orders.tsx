'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Filter, Plus, RefreshCw } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Badge, Card, Empty, PageHeader, PageSkeleton, StatusBadge } from '@/components/atoms'
import { useMeta } from '@/components/form'
import { NewWorkOrderModal } from '@/components/work-order-form'
import { CategoryBadge } from '@/components/badges'
import { WorkOrderPopup } from '@/components/work-order-popup'
import type { WorkOrderRow } from '@/lib/types'
import { can, fmtDate, titleCase, WORK_ORDER_STATUSES } from '@/lib/format'

type WoResponse = {
  rows: WorkOrderRow[]
  total: number
  page: number
  pages: number
  size: number
  summary: { total: number; done: number; progress: number; approval: number; withTasks: number }
}

const STATUS_OPTIONS = WORK_ORDER_STATUSES.map((s) => ({ value: s.value, label: s.label }))

export function WorkOrdersView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [newOpen, setNewOpen] = useState(searchParams.get('new') === '1')
  const [openWo, setOpenWo] = useState<string | null>(null)
  const [q, setQ] = useState(searchParams.get('q') || '')
  const [status, setStatus] = useState(searchParams.get('status') || '')
  const [category, setCategory] = useState(searchParams.get('category') || '')
  const [team, setTeam] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<WoResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { user } = useAuth()
  const { toast, askReason } = useUI()
  const meta = useMeta()

  const load = () => {
    setError(null)
    api
      .get<WoResponse>(`/api/work-orders${qs({ q, status, category, team, from, to, page, size: 12 })}`)
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }

  useEffect(() => {
    const timer = setTimeout(load, q ? 250 : 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, category, team, from, to, page])

  const moveStatus = (wo: WorkOrderRow, next: string) => {
    const apply = async (reason?: string) => {
      try {
        await api.patch(`/api/work-orders/${wo.id}/status`, { statusId: next, reason })
        toast('Status work order diperbarui', 'ok', `${wo.number} → ${next === 'done' ? 'DONE' : titleCase(next)}`)
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Gagal mengubah status', 'err')
      }
      load()
    }
    if (next === 'revisi' || next === 'menunggu_approval') askReason(`Ubah status ke ${titleCase(next)}`, apply)
    else apply()
  }

  if (error)
    return (
      <Card>
        <Empty title="Gagal memuat work order" desc={error}>
          <button className="btn" onClick={load}>
            Coba lagi
          </button>
        </Empty>
      </Card>
    )
  if (!data) return <PageSkeleton />

  return (
    <>
      <PageHeader
        title="Work Orders"
        subtitle="Seluruh work order dari data komersial — pemasangan baru, upgrade, trial, dismantle, dan lainnya."
        actions={
          <>
            <button className="btn hide-mobile" onClick={load}>
              <RefreshCw size={16} /> Muat ulang
            </button>
            <button className="btn pri" onClick={() => setNewOpen(true)}>
              <Plus size={16} /> Work Order Baru
            </button>
          </>
        }
      />
      <div className="grid g4 mb">
        <div className="kpi">
          <div className="top"><span>Total WO</span></div>
          <div className="n">{data.summary.total}</div>
          <div className="tr">{data.summary.withTasks} punya task divisi</div>
        </div>
        <div className="kpi">
          <div className="top"><span>PROGRESS</span></div>
          <div className="n">{data.summary.progress}</div>
          <div className="tr">sedang dikerjakan</div>
        </div>
        <div className="kpi">
          <div className="top"><span>DONE</span></div>
          <div className="n">{data.summary.done}</div>
          <div className="tr">selesai</div>
        </div>
        <div className="kpi">
          <div className="top"><span>Menunggu Approval</span></div>
          <div className="n">{data.summary.approval}</div>
          <div className="tr">perlu keputusan</div>
        </div>
      </div>
      <div className="tb">
        <input className="inp q" placeholder="Cari nomor WO, pelanggan, SID…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <select className="inp" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">Status: Semua</option>
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select className="inp" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }}>
          <option value="">Kategori: Semua</option>
          {(meta?.categories || []).map((c) => (
            <option key={c} value={c}>
              {titleCase(c)}
            </option>
          ))}
        </select>
        <select className="inp" value={team} onChange={(e) => { setTeam(e.target.value); setPage(1) }}>
          <option value="">Divisi: Semua</option>
          <option value="TEK">TEK</option>
          <option value="KOM">KOM</option>
          <option value="INF">INF</option>
          <option value="OPS">OPS</option>
        </select>
        <span className="mu" style={{ fontSize: 12 }}>
          <Filter size={14} style={{ verticalAlign: 'middle' }} /> Tanggal
        </span>
        <input className="inp" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1) }} />
        <span className="mu">–</span>
        <input className="inp" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1) }} />
        <span className="sp" />
        <button className="btn" onClick={() => { setQ(''); setStatus(''); setCategory(''); setTeam(''); setFrom(''); setTo(''); setPage(1) }}>
          Reset
        </button>
      </div>
      <div className="tw">
        <table className="t mtable">
          <thead>
            <tr>
              <th>Work Order</th>
              <th>Pelanggan</th>
              <th>Kategori</th>
              <th>Layanan</th>
              <th>SID</th>
              <th>Task Divisi</th>
              <th>Status</th>
              <th>Tenggat</th>
              <th>Tanggal</th>
              <th style={{ width: 96 }}></th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((wo) => (
              <tr key={wo.id} onClick={() => setOpenWo(wo.id)} style={{ cursor: 'pointer' }}>
                <td className="nw">
                  <button type="button" className="lnk" onClick={(e) => { e.stopPropagation(); setOpenWo(wo.id) }}>
                    <b>{wo.title}</b>
                  </button>
                  <div className="mu">{wo.customerName} · {wo.serviceName}{wo.capacity ? ` · ${wo.capacity}` : ''}</div>
                  <div style={{ marginTop: 2 }}>
                    <span className="code-chip wo">{wo.number}</span>
                  </div>
                </td>
                <td>
                  {wo.customerName}
                  <div className="mu">{wo.site}</div>
                </td>
                <td>
                  <CategoryBadge category={wo.category} />
                </td>
                <td>
                  {wo.serviceName}
                  <div className="mu">{wo.capacity || '—'}</div>
                </td>
                <td className="nw mu">{wo.sid || '—'}</td>
                <td className="nw">
                  {wo.teamIds.length ? (
                    <span className="row" style={{ gap: 3 }}>
                      {wo.teamIds.map((t) => (
                        <Badge key={t} label={t} color="blue" />
                      ))}
                    </span>
                  ) : (
                    <span className="mu">—</span>
                  )}
                  <div className="mu">
                    {wo.taskDone}/{wo.taskTotal} task
                  </div>
                </td>
                <td>
                  <StatusBadge status={wo.statusId} label={wo.statusName} />
                </td>
                <td className="nw">
                  <span className={wo.overdue ? 'dn fw' : ''}>{fmtDate(wo.dueDate)}</span>
                  {wo.overdue ? <div className="dn" style={{ fontSize: 11 }}>terlambat</div> : null}
                </td>
                <td className="nw mu">{fmtDate(wo.date)}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  {wo.transitions.length && (can(user?.role, 'Work Order', 'update') || can(user?.role, 'Work Order', 'approve')) ? (
                    <select
                      className="inp"
                      style={{ height: 26, fontSize: 12 }}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) moveStatus(wo, e.target.value)
                      }}
                    >
                      <option value="">Ubah →</option>
                      {wo.transitions.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button className="btn sm" onClick={(e) => { e.stopPropagation(); setOpenWo(wo.id) }}>
                      Buka
                    </button>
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
            <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Sebelumnya">
              <ChevronLeft size={12} />
            </button>
            {Array.from({ length: data.pages }, (_, i) => i + 1)
              .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 7)
              .map((p) => (
                <button key={p} className={`btn sm ${p === page ? 'pri' : ''}`} onClick={() => setPage(p)}>
                  {p}
                </button>
              ))}
            <button className="btn sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)} aria-label="Berikutnya">
              <ChevronRight size={12} />
            </button>
          </div>
        </div>
      </div>
      {newOpen && meta ? (
        <div className="ov show">
          <div className="panel w" role="dialog" aria-modal="true">
            <NewWorkOrderModal meta={meta} onClose={() => setNewOpen(false)} />
          </div>
        </div>
      ) : null}
      {openWo ? <WorkOrderPopup id={openWo} onClose={() => setOpenWo(null)} /> : null}
    </>
  )
}
