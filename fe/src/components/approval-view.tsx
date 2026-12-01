'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardList, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import { Badge, Empty, Kpi, PageHeader, PageSkeleton } from '@/components/atoms'
import { useUI } from '@/lib/ui'
import { fmtDate } from '@/lib/format'
import { WorkOrderPopup } from '@/components/work-order-popup'

/** Komponen & hook approval bersama untuk inbox, laporan, dan detail project. */

export type ApprovalRow = {
  id: string
  title: string
  status: string
  ref: string
  kind: string
  kindLabel: string
  date: string | null
  requester: { id: string; name: string; role: string } | null
  category: string | null
  customerName: string | null
  projectCode: string | null
  steps: { name: string; status: string; decider: string | null; decidedAt: string | null }[]
  workOrderId: string | null
  workOrderNumber: string | null
}

type ApprovalResponse = { rows: ApprovalRow[]; summary: { pending: number; approved: number; rejected: number } }

export function useApprovals(reloadKey = 0) {
  const [data, setData] = useState<ApprovalResponse | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    api
      .get<ApprovalResponse>('/api/approvals?size=100')
      .then(setData)
      .catch(() => setData(null))
  }, [tick, reloadKey])
  return { data, reload: () => setTick((value) => value + 1) }
}

export function useApprovalDecider() {
  const { toast, askReason } = useUI()
  const { reload } = useApprovals()
  const decide = async (id: string, decision: 'approve' | 'reject', comment?: string) => {
    try {
      const result = await api.patch<{ status: string }>(`/api/approvals/${id}`, { decision, comment: comment || '' })
      toast(decision === 'approve' ? 'Approval disetujui' : 'Approval ditolak', decision === 'approve' ? 'ok' : 'warn', result.status === 'partial' ? 'Tahap disetujui, menunggu tahap berikutnya' : undefined)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memproses approval', 'err')
    }
    reload()
  }
  return { decide, askReason, toast }
}

export function UsersView() {
  const { toast } = useUI()
  const [data, setData] = useState<{ users: { id: string; name: string; email: string; role: string; active: boolean; branch: string | null; openTasks: number }[]; summary: Record<string, number> } | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    api
      .get<NonNullable<typeof data>>('/api/users')
      .then(setData)
      .catch(() => setData(null))
  }, [tick])
  if (!data) return <PageSkeleton />
  const toggle = async (row: { id: string; active: boolean; name: string }) => {
    try {
      await api.patch('/api/users', { id: row.id, active: !row.active })
      toast(row.active ? 'Pengguna dinonaktifkan' : 'Pengguna diaktifkan', 'ok', row.name)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memperbarui pengguna', 'err')
    }
    setTick((value) => value + 1)
  }
  return (
    <>
      <PageHeader title="Pengguna & Role" subtitle="Akun yang dapat masuk ke MDP beserta role dan branch." />
      <div className="card">
        <div className="cb np">
          <table className="t">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Role</th>
                <th>Branch</th>
                <th>Task terbuka</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <b>{user.name}</b>
                  </td>
                  <td className="mu">{user.email}</td>
                  <td>
                    <span className={`badge b-${user.role === 'Admin' ? 'yellow' : user.role === 'Director' ? 'purple' : user.role === 'Manager' ? 'blue' : 'green'}`}>{user.role}</span>
                  </td>
                  <td>{user.branch || '—'}</td>
                  <td>{user.openTasks}</td>
                  <td>
                    <button className={`tg ${user.active ? 'on' : ''}`} aria-label="Aktif/nonaktif" onClick={() => toggle(user)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

/** Satu approval pada tahap yang menunggu keputusan. */
type PendingStep = { step: string; row: ApprovalRow }

/**
 * Daftar approval yang menunggu keputusan, satu baris per tahap.
 * Halaman `/approval/list` tidak ada lagi; pintu masuknya adalah ringkasan di Beranda.
 */
export function PendingApprovalsView({ openId }: { openId?: string }) {
  const { data } = useApprovals()
  const [openWo, setOpenWo] = useState<string | null>(null)
  if (!data) return <PageSkeleton />
  const pendingSteps: PendingStep[] = data.rows
    .filter((row) => row.status === 'pending')
    .map((row) => ({ row, step: row.steps.find((s) => s.status === 'pending')?.name || 'Menunggu' }))

  return (
    <>
      <PageHeader title="Approval" subtitle="Keputusan approval untuk work order TRIAL, BOD, DISMANTLE, dan ISOLIR." />
      <div className="grid g4 mb">
        <Kpi label="Menunggu" value={data.summary.pending} icon={ShieldCheck} color="#E2A300" up={false} trend={[String(data.summary.pending), 'perlu keputusan']} />
        <Kpi label="Disetujui" value={data.summary.approved} icon={CheckCircle2} color="#22A06B" trend={['', 'selesai']} />
        <Kpi label="Ditolak" value={data.summary.rejected} icon={AlertTriangle} color="#C9372C" trend={['', 'dikembalikan']} />
        <Kpi label="Total" value={data.rows.length} icon={ClipboardList} color="#0C66E4" trend={['', 'permintaan']} />
      </div>
      <div className="grid g12">
        <div className="s7">
          <div className="card">
            <div className="ch">
              <h3>Menunggu Tindakan</h3>
            </div>
            {pendingSteps.length ? (
              <table className="t">
                <thead>
                  <tr>
                    <th>Permintaan</th>
                    <th>Tahap</th>
                    <th>Pengaju</th>
                    <th>Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingSteps.map(({ row, step }) => {
                    const active = row.id === openId
                    return (
                      <tr key={row.id} className={active ? 'hl' : undefined} style={{ cursor: 'pointer' }} onClick={() => row.workOrderId && setOpenWo(row.workOrderId)}>
                        <td>
                          <b>{row.title}</b>
                          <div className="mu">{row.customerName || '—'} · {row.ref}</div>
                        </td>
                        <td className="nw">
                          <Badge label={step} color="yellow" />
                        </td>
                        <td>{row.requester?.name || '—'}</td>
                        <td className="nw mu">{fmtDate(row.date)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <Empty title="Tidak ada approval menunggu" desc="Semua permintaan telah diproses." />
            )}
          </div>
        </div>
        <div className="s5">
          <div className="card">
            <div className="ch">
              <h3>Riwayat</h3>
            </div>
            <ApprovalList rows={data.rows.filter((row) => row.status !== 'pending').slice(0, 8)} compact />
          </div>
        </div>
      </div>
      {openWo ? <WorkOrderPopup id={openWo} onClose={() => setOpenWo(null)} /> : null}
    </>
  )
}

export function ApprovalList({ rows, canDecide, onApprove, onReject, compact }: { rows: ApprovalRow[]; canDecide?: boolean; onApprove?: (id: string) => void; onReject?: (id: string) => void; compact?: boolean }) {
  if (!rows.length) return <Empty title="Tidak ada data approval" desc="Semua permintaan telah diproses." />
  return (
    <>
      {rows.map((approval) => (
        <div key={approval.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--sub)' }}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div className="sp" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{approval.title}</div>
              <div className="mu" style={{ fontSize: 12 }}>
                <Badge label={approval.kindLabel} color="gray" /> {approval.customerName || ''} · {approval.requester?.name || '—'} · {fmtDate(approval.date)}
              </div>
            </div>
            {approval.status === 'pending' && canDecide && onApprove && onReject ? (
              <div className="decide">
                <button className="btn" onClick={() => onReject(approval.id)}>
                  Tolak
                </button>
                <button className="btn pri" onClick={() => onApprove(approval.id)}>
                  Setujui
                </button>
              </div>
            ) : (
              <Badge label={approval.status} color={approval.status === 'approved' ? 'green' : approval.status === 'pending' ? 'yellow' : 'red'} />
            )}
          </div>
          {compact ? null : (
            <div className="row" style={{ marginTop: 6, gap: 6, flexWrap: 'wrap' }}>
              {approval.steps.map((step, index) => (
                <span key={index} className={`badge b-${step.status === 'approved' ? 'green' : step.status === 'rejected' ? 'red' : 'gray'}`}>
                  {index + 1}. {step.name} · {step.status}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  )
}
