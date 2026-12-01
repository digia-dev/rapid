'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Activity, AlertTriangle, Briefcase, Building2, CheckCircle2, ClipboardList, ListChecks, ShieldCheck, Truck } from 'lucide-react'
import { api } from '@/lib/api'
import type { DashboardData, Meta } from '@/lib/types'
import { fmtDate, relTime, teamName, titleCase } from '@/lib/format'
import { Badge, Card, Kpi, PageSkeleton, ProgressBar, StatusBadge, Tabs } from '@/components/atoms'
import { useAuth } from '@/lib/auth'
import { useApprovals } from '@/components/approval-view'
import { WorkOrderPopup } from '@/components/work-order-popup'

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'mywork', label: 'Pekerjaan Saya' },
  { key: 'notifications', label: 'Notifikasi' },
  { key: 'approval', label: 'Ringkasan Approval' },
  { key: 'delivery', label: 'Delivery Overview' },
  { key: 'team', label: 'Performa Tim' },
]

export function useDashboardData() {
  const [state, setState] = useState<{ data: (DashboardData & { meta: Meta }) | null; error: string | null }>({ data: null, error: null })
  useEffect(() => {
    api
      .get<DashboardData & { meta: Meta }>('/api/dashboard?meta=1')
      .then((d) => setState({ data: d, error: null }))
      .catch((e: Error) => setState({ data: null, error: e.message }))
  }, [])
  return state
}

export function DashboardHeader({ current }: { current: string }) {
  const { user } = useAuth()
  const hour = new Date().getHours()
  const greeting = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam'
  const subtitle =
    current === 'overview'
      ? 'Ringkasan operasional delivery & data project Rapid Network.'
      : current === 'mywork'
        ? 'Task yang di-assign kepada Anda.'
        : current === 'notifications'
          ? 'Approval baru dan perubahan status yang perlu perhatian.'
          : current === 'approval'
            ? 'Keputusan approval untuk work order TRIAL, BOD, DISMANTLE, dan ISOLIR.'
            : current === 'delivery'
              ? 'Posisi delivery setiap work order di seluruh siklus.'
              : 'Performa task per divisi TEK, KOM, INF, OPS.'
  return (
    <>
      <div className="ph">
        <div>
          <h1>{current === 'overview' ? `${greeting}, ${user?.name.split(' ')[0] || ''}` : TABS.find((t) => t.key === current)?.label}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="acts">
          {current === 'overview' ? (
            <>
              <Link className="btn" href="/database/surveys">
                <ClipboardList size={16} /> Survey
              </Link>
              <Link className="btn pri" href="/project/workorders?new=1">
                <ListChecks size={16} /> Buat Work Order
              </Link>
            </>
          ) : null}
        </div>
      </div>
      <Tabs items={TABS} current={current} href={(key) => `/dashboard/${key}`} />
    </>
  )
}

export function DashboardPage({ view }: { view: string }) {
  const [woOpen, setWo] = useState<string | null>(null)
  return (
    <>
      <DashboardHeader current={view} />
      {view === 'overview' ? <Overview onOpenWo={setWo} /> : null}
      {view === 'delivery' ? <Delivery /> : null}
      {view === 'team' ? <Team /> : null}
      {['mywork', 'notifications', 'approval'].includes(view) ? null : null}
      {woOpen ? <WorkOrderPopup id={woOpen} onClose={() => setWo(null)} /> : null}
    </>
  )
}

const STATUS_COLOR: Record<string, string> = { done: '#22A06B', progress: '#0C66E4', menunggu_approval: '#E2A300', draft: '#8590A2', revisi: '#E56910' }
const STATUS_LABEL: Record<string, string> = { done: 'DONE', progress: 'PROGRESS', menunggu_approval: 'MENUNGGU APPROVAL', draft: 'DRAFT', revisi: 'REVISI' }

function Overview({ onOpenWo }: { onOpenWo: (id: string) => void }) {
  const { data } = useDashboardData()
  if (!data) return <PageSkeleton />
  const d = data
  const completion = d.kpi.workOrders ? Math.round((d.kpi.completedWorkOrders / d.kpi.workOrders) * 100) : 0
  const statusOrder = ['done', 'progress', 'menunggu_approval', 'draft', 'revisi']
  const totalWo = d.statusCounts.reduce((n, s) => n + s.count, 0) || 1
  let offset = 0
  const stops = statusOrder.map((id) => {
    const count = d.statusCounts.find((s) => s.id === id)?.count || 0
    const start = (offset / totalWo) * 360
    offset += count
    return `${STATUS_COLOR[id]} ${start}deg ${(offset / totalWo) * 360}deg`
  })
  const maxMonth = Math.max(1, ...d.monthly.map((m) => Math.max(m.created, m.done)))

  return (
    <>
      <div className="grid g6 mb">
        <Kpi label="Project Aktif" value={d.kpi.activeProjects} icon={Briefcase} color="#0C66E4" trend={[String(d.kpi.totalProjects), 'total project']} />
        <Kpi label="WO Progress" value={d.kpi.workOrdersProgress} icon={Activity} color="#8270DB" trend={[String(d.kpi.workOrders), 'total work order']} />
        <Kpi label="WO Selesai" value={d.kpi.completedWorkOrders} icon={CheckCircle2} color="#22A06B" trend={[`${completion}%`, 'dari total WO']} />
        <Kpi label="Approval Menunggu" value={d.kpi.pendingApprovals} icon={ShieldCheck} color="#E2A300" up={false} trend={[String(d.kpi.pendingApprovals), 'perlu keputusan']} />
        <Kpi label="Customer Aktif" value={d.kpi.activeCustomers} icon={Building2} color="#1D9AAA" trend={[String(d.kpi.surveys), 'survey tercatat']} />
        <Kpi label="Task Selesai" value={`${d.kpi.tasksDone}/${d.kpi.tasks}`} icon={ListChecks} color="#E56910" trend={[`${d.kpi.tasks ? Math.round((d.kpi.tasksDone / d.kpi.tasks) * 100) : 0}%`, 'completion']} />
      </div>
      <div className="grid g12 mb">
        <div className="s4">
          <Card title="Status Work Order">
            <div className="donut">
              <div className="ring" style={{ background: `conic-gradient(${stops.join(',')})` }}>
                <div className="inner">
                  <div>
                    <b>{d.kpi.workOrders}</b>work order
                  </div>
                </div>
              </div>
              <div className="legend">
                {statusOrder.map((id) => (
                  <span key={id}>
                    <i style={{ background: STATUS_COLOR[id] }} />
                    {STATUS_LABEL[id]} · {d.statusCounts.find((s) => s.id === id)?.count || 0}
                  </span>
                ))}
              </div>
            </div>
          </Card>
        </div>
        <div className="s8">
          <Card title="Work Order per Bulan" action={<span className="mu" style={{ fontSize: 12 }}>dibuat vs selesai</span>}>
            <div className="minichart">
              {d.monthly.slice(-12).map((m) => (
                <div className="barwrap" key={m.month} title={`${m.month}: ${m.created} dibuat, ${m.done} selesai`}>
                  <div style={{ display: 'flex', gap: 3, width: '100%', alignItems: 'flex-end', height: 96 }}>
                    <div className="barbg" style={{ height: `${(m.created / maxMonth) * 100}%`, minHeight: 3 }}>
                      <div className="barfill" style={{ height: '100%', background: '#0C66E4' }} />
                    </div>
                    <div className="barbg" style={{ height: `${(m.done / maxMonth) * 100}%`, minHeight: 3 }}>
                      <div className="barfill" style={{ height: '100%', background: '#22A06B' }} />
                    </div>
                  </div>
                  <span className="lbl">{m.month.slice(2)}</span>
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: 16, fontSize: 12, color: 'var(--mut)' }}>
              <span className="row" style={{ gap: 4 }}>
                <i style={{ width: 10, height: 10, borderRadius: 3, background: '#0C66E4', display: 'block' }} /> Dibuat
              </span>
              <span className="row" style={{ gap: 4 }}>
                <i style={{ width: 10, height: 10, borderRadius: 3, background: '#22A06B', display: 'block' }} /> Selesai (DONE)
              </span>
            </div>
          </Card>
        </div>
      </div>
      <div className="grid g12 mb">
        <div className="s8">
          <Card title="Work Order Terbaru" np action={<Link href="/project/workorders">Lihat semua →</Link>}>
            <div className="tw" style={{ border: 0, borderRadius: 0 }}>
              <table className="t">
                <thead>
                  <tr>
                    <th>No. WO</th>
                    <th>Pelanggan</th>
                    <th>Kategori</th>
                    <th>Layanan</th>
                    <th>Task</th>
                    <th>Status</th>
                    <th>Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recentWorkOrders.map((wo) => (
                    <tr key={wo.id} onClick={() => onOpenWo(wo.id)} style={{ cursor: 'pointer' }}>
                      <td className="nw">
                        <button type="button" className="lnk" onClick={(e) => { e.stopPropagation(); onOpenWo(wo.id) }}>
                          {wo.number}
                        </button>
                      </td>
                      <td>{wo.customerName}</td>
                      <td className="nw">{titleCase(wo.category)}</td>
                      <td className="mu">{wo.serviceName}</td>
                      <td className="nw">
                        {wo.taskDone}/{wo.taskTotal}
                      </td>
                      <td>
                        <StatusBadge status={wo.statusId} label={wo.statusName} />
                      </td>
                      <td className="nw">{fmtDate(wo.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <div className="s4">
          <Card title="Approval Center" np action={<Link href="/approval/list">{d.kpi.pendingApprovals} menunggu →</Link>}>
            {d.pendingApprovalRows.length ? (
              d.pendingApprovalRows.map((a) => (
                <div key={a.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--sub)' }}>
                  <Link href={`/approval/list?open=${a.id}`} style={{ fontWeight: 600 }}>
                    {a.title}
                  </Link>
                  <div className="mu" style={{ fontSize: 12 }}>
                    {a.requester || '—'} · {fmtDate(a.date)}
                  </div>
                </div>
              ))
            ) : (
              <div className="empty sm">Tidak ada approval menunggu.</div>
            )}
          </Card>
        </div>
      </div>
      <div className="grid g2 mb">
        <Card title="Distribusi per Kategori">
          <div style={{ display: 'grid', gap: 8 }}>
            {d.categoryCounts.slice(0, 9).map((c) => (
              <div key={c.category} className="row">
                <span style={{ width: 170, fontSize: 12.5, fontWeight: 600 }}>{titleCase(c.category)}</span>
                <div className="prog sp">
                  <div className="bar">
                    <i style={{ width: `${(c.count / (d.categoryCounts[0]?.count || 1)) * 100}%` }} />
                  </div>
                  <span>{c.count}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Aktivitas Terbaru" action={<Link href="/project/activity">Lihat semua →</Link>}>
          <div className="tl">
            {d.activities.slice(0, 8).map((a) => (
              <div key={a.id} className="tli">
                <div>
                  <b>{a.user}</b> {a.detail}
                </div>
                <small>
                  {a.project ? `${a.project} · ` : ''}
                  {relTime(a.at)}
                </small>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}

function Delivery() {
  const { data } = useDashboardData()
  if (!data) return <PageSkeleton />
  const d = data
  const stages = [
    { name: 'Draft', count: d.statusCounts.find((s) => s.id === 'draft')?.count || 0, color: '#8590A2' },
    { name: 'Survey', count: d.kpi.surveys, color: '#8270DB' },
    { name: 'Approval', count: d.statusCounts.find((s) => s.id === 'menunggu_approval')?.count || 0, color: '#E2A300' },
    { name: 'PROGRESS', count: d.kpi.workOrdersProgress, color: '#0C66E4' },
    { name: 'DONE', count: d.kpi.completedWorkOrders, color: '#22A06B' },
  ]
  return (
    <>
      <Card title="Delivery Pipeline" className="mb">
        <div className="stepper">
          {stages.map((s) => (
            <div key={s.name} className="stp cur" style={{ color: s.color }}>
              <i style={{ background: s.color, borderColor: s.color, color: '#fff' }}>{s.count}</i>
              {s.name}
            </div>
          ))}
        </div>
      </Card>
      <div className="grid g4 mb">
        <Kpi label="Total Work Order" value={d.kpi.workOrders} icon={Briefcase} color="#0C66E4" />
        <Kpi label="DONE" value={d.kpi.completedWorkOrders} icon={CheckCircle2} color="#22A06B" />
        <Kpi label="Approval menunggu" value={d.kpi.pendingApprovals} icon={ShieldCheck} color="#E2A300" up={false} />
        <Kpi label="Project overdue" value={d.kpi.overdueProjects} icon={AlertTriangle} color="#C9372C" up={false} />
      </div>
      <Card title="Work Order per Kategori" np>
        <table className="t">
          <thead>
            <tr>
              <th>Kategori</th>
              <th>Jumlah</th>
              <th>Porsi</th>
            </tr>
          </thead>
          <tbody>
            {d.categoryCounts.map((c) => (
              <tr key={c.category}>
                <td>
                  <b>{titleCase(c.category)}</b>
                </td>
                <td>{c.count}</td>
                <td style={{ width: 240 }}>
                  <ProgressBar value={d.kpi.workOrders ? Math.round((c.count / d.kpi.workOrders) * 100) : 0} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}

function Team() {
  const { data } = useDashboardData()
  const approvals = useApprovals()
  if (!data) return <PageSkeleton />
  void approvals
  const d = data
  return (
    <>
      <div className="grid g4 mb">
        <Kpi label="Total Task" value={d.kpi.tasks} icon={ListChecks} color="#0C66E4" />
        <Kpi label="Selesai" value={d.kpi.tasksDone} icon={CheckCircle2} color="#22A06B" />
        <Kpi label="Open / progress" value={d.kpi.tasks - d.kpi.tasksDone} icon={Truck} color="#E2A300" up={false} />
        <Kpi label="Work Order aktif" value={d.kpi.workOrdersProgress} icon={Briefcase} color="#8270DB" />
      </div>
      <Card title="Performa per Divisi" np>
        <table className="t">
          <thead>
            <tr>
              <th>Divisi</th>
              <th>Total</th>
              <th>Selesai</th>
              <th>Open</th>
              <th>Completion</th>
            </tr>
          </thead>
          <tbody>
            {d.byTeam.map((t) => (
              <tr key={t.id}>
                <td>
                  <b>{teamName(t.id)}</b> <span className="mu">({t.id})</span>
                </td>
                <td>{t.total}</td>
                <td>{t.done}</td>
                <td className={t.open ? 'dn fw' : ''}>{t.open}</td>
                <td style={{ width: 220 }}>
                  <ProgressBar value={t.total ? Math.round((t.done / t.total) * 100) : 0} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div style={{ height: 16 }} />
      <div className="note">
        <AlertTriangle size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> Data task berasal dari sheet divisi TEK, KOM, INF, OPS. Divisi OPS belum memiliki entri task pada data sumber.
      </div>
    </>
  )
}

void Badge
void usePathname
