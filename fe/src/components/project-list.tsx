'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, FolderKanban, Plus } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Badge, Card, Empty, PageHeader, PageSkeleton, PriorityBadge, ProgressBar, StatusBadge } from '@/components/atoms'
import { FormModal, useMeta } from '@/components/form'
import type { ProjectRow } from '@/lib/types'
import { fmtDate, relTime, stageLabel } from '@/lib/format'
import { Chart } from '@/components/chart'
import { WorkOrderPopup } from '@/components/work-order-popup'

type ProjectResponse = {
  rows: ProjectRow[]
  total: number
  page: number
  pages: number
  size: number
  summary: {
    total: number
    aktif: number
    selesai: number
    draft: number
    ditahan: number
    batal: number
    overdue: number
    customerCount: number
    byStage?: { stage: string; count: number }[]
    byPriority?: { priority: string; count: number }[]
  }
}

const STAGES = [
  'Request Received', 'Data Verification', 'Survey', 'Survey Review', 'Feasibility Review',
  'Document Preparation', 'Approval', 'Work Order', 'Scheduling', 'Execution', 'Verification', 'BAST', 'Completed',
]

/** Nama project = layanan yang dikerjakan; nama pelanggan tidak diulang. */
function projectLabel(p: ProjectRow): string {
  if (p.serviceNames.length) {
    const head = p.serviceNames.slice(0, 2).join(' · ')
    return p.serviceNames.length > 2 ? `${head} +${p.serviceNames.length - 2}` : head
  }
  return p.name.replace(/\s+—\s+.*$/, '')
}

/** Terjemahan ringkas nama stage. */


export function ProjectsView({ scope = 'all' }: { scope?: 'all' | 'mine' }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ProjectResponse | null>(null)
  const [view, setView] = useState<'list' | 'board'>('list')
  // `?new=1` membuka form project baru (dipakai menu Buat dan halaman pelanggan).
  const [newOpen, setNewOpen] = useState(searchParams.get('new') === '1')
  // `?wo=<id>` membuka popup work order (tautan dari Asisten AI dan pencarian global).
  const [openWo, setOpenWo] = useState<string | null>(searchParams.get('wo'))
  const meta = useMeta()

  useEffect(() => {
    api
      .get<ProjectResponse>(`/api/projects${qs({ q, status, stage: stageFilter, page, size: 15, mine: scope === 'mine' ? 1 : undefined })}`)
      .then(setData)
      .catch(() => setData(null))
  }, [q, status, stageFilter, page, scope])

  if (!data) return <PageSkeleton />

  const closeWo = () => {
    setOpenWo(null)
    if (searchParams.get('wo')) router.replace('/project/all', { scroll: false })
  }

  const boardStatus = ['draft', 'aktif', 'selesai', 'ditahan', 'batal']

  return (
    <>
      <PageHeader
        title={scope === 'mine' ? 'Project Saya' : 'Semua Project'}
        subtitle={
          scope === 'mine'
            ? 'Project yang Anda kelola.'
            : 'Project adalah kegiatan per pelanggan + site; berisi layanan (SID), work order, survey, task divisi, dan dokumen.'
        }
        actions={
          <>
            <div className="seg">
              <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
                List
              </button>
              <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>
                Board
              </button>
            </div>
            <button className="btn pri" onClick={() => setNewOpen(true)}>
              <Plus size={16} /> Project Baru
            </button>
          </>
        }
      />
      <Card title="Ringkasan Project" className="mb" action={<span className="mu" style={{ fontSize: 12 }}>{data.summary.total} project · {data.summary.customerCount} pelanggan</span>}>
        <div className="row wrap" style={{ gap: 16, alignItems: 'stretch' }}>
          <div style={{ flex: '1 1 220px', minWidth: 200 }}>
            <Chart
              type="donut"
              labels={['Draft', 'Aktif', 'Selesai', 'Ditahan']}
              series={[data.summary.draft, data.summary.aktif, data.summary.selesai, data.summary.ditahan + data.summary.batal]}
              colors={['#8590A2', '#0C66E4', '#22A06B', '#E56910']}
              height={230}
            />
          </div>
          <div style={{ flex: '1 1 320px', minWidth: 260 }}>
            <Chart
              type="bar"
              categories={['Aktif', 'Selesai', 'Terlambat']}
              series={[{ name: 'Project', data: [data.summary.aktif, data.summary.selesai, data.summary.overdue] }]}
              // Warna per batang: aktif, selesai, terlambat (kategori ke-4 tidak ada).
              colors={['#0C66E4', '#22A06B', '#E56910', '#E56910']}
              height={230}
            />
            <div className="mu" style={{ fontSize: 11.5, textAlign: 'center' }}>
              Aktif {data.summary.aktif} · Selesai {data.summary.selesai} · Terlambat {data.summary.overdue}
            </div>
          </div>
          <div style={{ flex: '1 1 260px', minWidth: 240 }}>
            <Chart
              type="bar"
              horizontal
              categories={['Critical', 'High', 'Medium', 'Low']}
              series={[{ name: 'Project', data: ['Critical', 'High', 'Medium', 'Low'].map((priority) => data.summary.byPriority?.find((r) => r.priority === priority)?.count ?? 0) }]}
              colors={['#E56910']}
              height={230}
            />
          </div>
        </div>
        <div className="grid g4" style={{ gap: 12, marginTop: 12 }}>
          {[
            ['Total Project', data.summary.total, 'project'],
            ['Aktif', data.summary.aktif, 'sedang berjalan'],
            ['Selesai', data.summary.selesai, 'semua WO DONE'],
            ['Terlambat', data.summary.overdue, 'melewati target'],
          ].map(([label, value, hint]) => (
            <div key={String(label)} className="srow" style={{ padding: '2px 0', borderBottom: 0 }}>
              <small>{label}</small>
              <b style={{ fontSize: 16 }}>{value}</b>
              <span className="mu" style={{ fontSize: 11 }}>{hint}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="tb">
        <input className="inp q" placeholder="Cari project, pelanggan, site…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <select className="inp" value={stageFilter} onChange={(e) => { setStageFilter(e.target.value); setPage(1) }}>
          <option value="">Stage: Semua</option>
          {STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {stageLabel(stage)}
            </option>
          ))}
        </select>
        <select className="inp" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">Status: Semua</option>
          <option value="draft">Draft</option>
          <option value="aktif">Aktif</option>
          <option value="selesai">Selesai</option>
          <option value="ditahan">Ditahan</option>
        </select>
        <span className="sp" />
        <div className="seg">
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
            List
          </button>
          <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>
            Board
          </button>
        </div>
      </div>

      {view === 'board' ? (
        <div className="kb">
          {boardStatus.map((s) => {
            const list = data.rows.filter((p) => p.status === s)
            return (
              <div className="kc" key={s}>
                <h4>
                  <span>{s}</span>
                  <span>{list.length}</span>
                </h4>
                {list.length ? (
                  list.map((p) => (
                    <div className="kcard" key={p.id} onClick={() => router.push(`/project/detail/${p.id}/overview`)} style={{ cursor: 'pointer' }}>
                      <span className="ti">{projectLabel(p)}</span>
                      <div className="mu" style={{ fontSize: 12 }}>{p.site}</div>
                      <div style={{ marginTop: 4 }}>
                        <span className="code-chip muted">{p.code}</span>
                      </div>
                      <div className="mu clamp-sm" style={{ fontSize: 12 }}>{stageLabel(p.stage)}</div>
                      <div style={{ marginTop: 8 }}>
                        <ProgressBar value={p.progress} />
                      </div>
                      <div className="ft">
                        <span>{p.workOrderCount} WO</span>
                        <span className="sp" />
                        <span className={p.overdue ? 'dn' : ''}>{p.dueDate ? fmtDate(p.dueDate) : '—'}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="mu" style={{ padding: 10, textAlign: 'center', fontSize: 12 }}>
                    Tidak ada project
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
                <th>Project</th>
                <th>Stage</th>
                <th>Prioritas</th>
                <th>WO</th>
                <th>Progress</th>
                <th>Status</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((p) => (
                <tr key={p.id} onClick={() => router.push(`/project/detail/${p.id}/overview`)} style={{ cursor: 'pointer' }}>
                  <td>
                    <Link href={`/project/detail/${p.id}/overview`} onClick={(e) => e.stopPropagation()} style={{ fontWeight: 700 }}>
                      {projectLabel(p)}
                    </Link>
                    <div style={{ marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="code-chip muted">{p.code}</span>
                      <span className="mu" style={{ fontSize: 11.5 }}>{p.site}</span>
                    </div>
                  </td>
                  <td className="nw" style={{ fontSize: 12.5 }}>{stageLabel(p.stage)}</td>
                  <td className="nw">
                    <PriorityBadge priority={p.priority} />
                  </td>
                  <td className="nw">
                    {p.workOrderCount} <span className="mu">({p.activeWorkOrders} aktif)</span>
                  </td>
                  <td style={{ minWidth: 130 }}>
                    <ProgressBar value={p.progress} />
                  </td>
                  <td>
                    <StatusBadge status={p.status} />
                  </td>
                  <td className={`nw ${p.overdue ? 'dn fw' : ''}`}>{fmtDate(p.dueDate)}</td>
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
      {openWo ? <WorkOrderPopup id={openWo} onClose={closeWo} /> : null}
      {newOpen && meta ? (
        <div className="ov show">
          <div className="panel" role="dialog" aria-modal="true">
            <NewProjectModal meta={meta} onClose={() => setNewOpen(false)} />
          </div>
        </div>
      ) : null}
      <div className="mu" style={{ fontSize: 11.5, marginTop: 10 }}>
        Masuk sebagai {user?.name}. Project otomatis terbentuk dari data layanan pelanggan (CLIENT) dan work order.
      </div>
    </>
  )
}

function NewProjectModal({ meta, onClose }: { meta: NonNullable<ReturnType<typeof useMeta>>; onClose: () => void }) {
  const { toast } = useUI()
  return (
    <FormModal
      title="Project Baru"
      fields={[
        { name: 'customerId', label: 'Pelanggan', type: 'select', required: true, full: true, options: meta.customers.map((c) => ({ value: c.id, label: `${c.customerId} — ${c.name}` })) },
        { name: 'site', label: 'Site / Lokasi', required: true, value: 'Jakarta' },
        { name: 'name', label: 'Nama project (opsional)', value: '' },
        { name: 'managerId', label: 'Manager', type: 'select', options: meta.users.filter((u) => u.role === 'Manager').map((u) => ({ value: u.id, label: u.name })) },
        { name: 'dueDate', label: 'Target selesai', type: 'date', value: '' },
        { name: 'description', label: 'Deskripsi', type: 'textarea', full: true, value: '' },
      ]}
      submitLabel="Buat project"
      onSubmit={async (values) => {
        const result = await api.post<{ id: string; code: string }>('/api/projects/update', {
          customerId: values.customerId,
          site: values.site,
          name: values.name || undefined,
          managerId: values.managerId || undefined,
          dueDate: values.dueDate || null,
          description: values.description || undefined,
        })
        toast('Project dibuat', 'ok', result.code)
        window.location.href = `/project/detail/${result.id}/overview`
      }}
      onClose={onClose}
    />
  )
}

export function ActivityView() {
  const [rows, setRows] = useState<{ id: string; detail: string; action: string; user: string; project: string | null; at: string }[] | null>(null)
  useEffect(() => {
    api
      .get<{ activities: { id: string; detail: string; action: string; user: string; project: string | null; at: string }[] }>('/api/dashboard')
      .then((d) => setRows(d.activities))
      .catch(() => setRows([]))
  }, [])
  if (!rows) return <PageSkeleton />
  return (
    <>
      <PageHeader title="Aktivitas" subtitle="Log kronologis perubahan data project, work order, task dan approval." />
      <Card>
        {rows.length ? (
          <div className="tl">
            {rows.map((a) => (
              <div key={a.id} className="tli">
                <div>
                  <Badge label={a.action} color="gray" /> <b>{a.user}</b> {a.detail}
                </div>
                <small>
                  {a.project ? `${a.project} · ` : ''}
                  {relTime(a.at)}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="Belum ada aktivitas" desc="Aktivitas akan tercatat otomatis saat data berubah." icon={FolderKanban} />
        )}
      </Card>
    </>
  )
}
