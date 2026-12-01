'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Activity, AlertTriangle, ArrowRight, Briefcase, ClipboardList, FolderKanban } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { Card, Empty, Kpi, PageHeader, PageSkeleton } from '@/components/atoms'
import { useDashboardData } from '@/lib/dashboard'
import { useInbox } from '@/lib/inbox'
import { Chart } from '@/components/chart'
import { relTime } from '@/lib/format'

/**
 * Beranda — satu halaman ringkasan.
 * Menggabungkan Dashboard → Overview, Pekerjaan Saya, Notifikasi, Delivery Overview,
 * dan Performa Tim menjadi satu tampilan.
 */

/** Aktivitas global dengan filter project/user, dipakai di Beranda → Aktivitas. */
export function ActivityFeed({ limit }: { limit?: number }) {
  const { data, error } = useDashboardData()
  if (error) return <Card><Empty title="Gagal memuat aktivitas" desc={error} /></Card>
  if (!data) return <PageSkeleton />
  const rows = limit ? data.activities.slice(0, limit) : data.activities
  if (!rows.length) return <Card><Empty title="Belum ada aktivitas" desc="Aktivitas tercatat otomatis saat data berubah." icon={Activity} /></Card>
  return (
    <div className="tl">
      {rows.map((activity) => (
        <div key={activity.id} className="tli">
          <div className="tli-body clamp-sm">
            <b>{activity.user}</b> {activity.detail}
          </div>
          <small className="hide-sm">
            {activity.project ? `${activity.project} · ` : ''}
            {relTime(activity.at)}
          </small>
        </div>
      ))}
    </div>
  )
}

export function HomeView() {
  const { user } = useAuth()
  const { data, error } = useDashboardData()
  const { counts, items } = useInbox()
  const [tasks, setTasks] = useState<{ open: number; done: number } | null>(null)

  useEffect(() => {
    api
      .get<{ summary: Record<string, number> }>('/api/tasks?size=1')
      .then((response) => setTasks({ open: response.summary.total - response.summary.done, done: response.summary.done }))
      .catch(() => setTasks({ open: 0, done: 0 }))
  }, [])

  if (error) return <Card><Empty title="Gagal memuat beranda" desc={error} /></Card>
  if (!data) return <PageSkeleton />

  const hour = new Date().getHours()
  const greeting = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam'
  const taskOpen = tasks?.open ?? 0
  const taskDone = tasks?.done ?? 0
  const totalInbox = counts.approval + counts.task + counts.dokumen

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user?.name.split(' ')[0] || ''}`}
        subtitle="Ringkasan operasional delivery & data project Rapid Network."
        actions={
          <Link className="btn pri" href="/beranda/inbox">
            Buka inbox <ArrowRight size={14} />
          </Link>
        }
      />
      <div className="grid g4 mb">
        <Kpi label="Project aktif" value={data.kpi.activeProjects} icon={FolderKanban} color="#0C66E4" trend={[String(data.kpi.totalProjects), 'total']} />
        <Kpi label="Work order berjalan" value={data.kpi.workOrdersProgress} icon={Briefcase} color="#E2A300" trend={[String(data.kpi.completedWorkOrders), 'selesai']} />
        <Kpi label="Task terbuka" value={taskOpen} icon={ClipboardList} color="#22A06B" trend={[String(taskDone), 'selesai']} />
        <Kpi label="Inbox" value={totalInbox} icon={AlertTriangle} color="#C9372C" trend={[String(counts.approval), 'approval']} up={false} />
      </div>
      {/* Ringkasan "hari ini" — teks 3 baris, khusus mobile; grafik diganti ini agar cepat dibaca. */}
      <div className="today mb">
        <b>Hari ini</b>
        <span>
          {data.kpi.workOrders} work order · {data.kpi.workOrdersProgress} berjalan · {data.kpi.completedWorkOrders} selesai
        </span>
        <span>
          {taskOpen} task terbuka · {counts.task} lewat tenggat · {counts.approval} approval menunggu
        </span>
      </div>
      <div className="grid g12">
        <div className="s7">
          <Card title="Inbox" np action={<Link href="/beranda/inbox">Buka inbox →</Link>}>
            {items.length || counts.approval ? (
              <>
                <div className="srow" style={{ padding: '10px 16px' }}>
                  <div>Approval menunggu</div>
                  <Link href="/beranda/inbox/approval">
                    <b>{counts.approval}</b> item
                  </Link>
                </div>
                <div className="srow" style={{ padding: '10px 16px' }}>
                  <div>Task lewat tenggat</div>
                  <Link href="/beranda/inbox/task">
                    <b>{counts.task}</b> item
                  </Link>
                </div>
                <div className="srow" style={{ padding: '10px 16px' }}>
                  <div>Dokumen belum lengkap</div>
                  <Link href="/beranda/inbox/dokumen">
                    <b>{counts.dokumen}</b> project
                  </Link>
                </div>
              </>
            ) : (
              <Empty title="Tidak ada yang menunggu" desc="Semua approval, task, dan dokumen beres." />
            )}
          </Card>
          <Card title="Aktivitas terbaru" np action={<Link href="/beranda/aktivitas">Semua →</Link>}>
            <ActivityFeed limit={6} />
          </Card>
        </div>
        <div className="s5 charts-home">
          <Card title="Status work order">
            <Chart
              type="donut"
              series={data.statusCounts.map((status) => status.count)}
              labels={data.statusCounts.map((status) => status.id.toUpperCase())}
              height={230}
            />
          </Card>
          <Card title="Beban per divisi">
            <Chart
              type="bar"
              series={[
                { name: 'Terbuka', data: data.byTeam.filter((team) => team.id !== 'GEN').map((team) => team.open) },
                { name: 'Selesai', data: data.byTeam.filter((team) => team.id !== 'GEN').map((team) => team.done) },
              ]}
              categories={data.byTeam.filter((team) => team.id !== 'GEN').map((team) => team.id)}
              stacked
              height={230}
            />
          </Card>
        </div>
      </div>
      <Card title="Work order masuk vs selesai per bulan" className="mb charts-home">
        {data.monthly?.length ? (
          <Chart
            type="area"
            series={[
              { name: 'Masuk', data: data.monthly.map((month) => month.created) },
              { name: 'Selesai', data: data.monthly.map((month) => month.done) },
            ]}
            categories={data.monthly.map((month) => month.month)}
            height={260}
          />
        ) : (
          <Empty title="Belum ada data bulanan" desc="Data muncul setelah ada work order." />
        )}
      </Card>
    </>
  )
}

export function ActivityPageView() {
  return (
    <>
      <PageHeader title="Aktivitas" subtitle="Log kronologis seluruh perubahan data, bisa difilter lewat laporan Log Aktivitas." />
      <Card>
        <ActivityFeed />
      </Card>
    </>
  )
}
