'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, ClipboardList, RefreshCw, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Card, Empty, Kpi, PageHeader, PageSkeleton } from '@/components/atoms'
import { ApprovalList, useApprovals } from '@/components/approval-view'
import { useInbox, type InboxCounts, type InboxItem } from '@/lib/inbox'
import { INBOX_TABS, type InboxTab } from '@/lib/inbox-tabs'

/**
 * Inbox — satu inbox untuk seluruh hal yang menunggu keputusan user.
 * Dulu bernama "Perlu Tindakan".
 */

export function InboxView({ initialTab = 'semua', onTabChange }: { initialTab?: InboxTab; onTabChange?: (tab: InboxTab) => void }) {
  const router = useRouter()
  const { user } = useAuth()
  const { toast, askReason } = useUI()
  const { data: approvals, reload: reloadApprovals } = useApprovals()
  const { items, counts, ready, reload: reloadInbox } = useInbox()
  const [tab, setTab] = useState<InboxTab>(initialTab)
  const canDecide = ['Manager', 'Director', 'Admin'].includes(user?.role || '')
  const loading = !approvals || !ready
  const approvalRows = (approvals?.rows || []).filter((row) => (tab === 'dokumen' ? false : tab === 'task' ? false : row.status === 'pending'))
  const sections: InboxTab[] = tab === 'semua' ? ['approval', 'task', 'dokumen'] : [tab]

  const reload = () => {
    reloadApprovals()
    reloadInbox()
  }

  const approve = async (id: string) => {
    try {
      const result = await api.patch<{ status: string }>(`/api/approvals/${id}`, { decision: 'approve' })
      toast('Approval disetujui', 'ok', result.status === 'partial' ? 'Menunggu tahap berikutnya' : 'Semua tahap selesai')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memproses', 'err')
    }
    reload()
  }
  if (loading) return <PageSkeleton />

  const reject = (id: string) =>
    askReason(
      'Tolak approval',
      (reason) => {
        api
          .patch(`/api/approvals/${id}`, { decision: 'reject', comment: reason })
          .catch((error: Error) => toast(error.message, 'err'))
          .finally(reload)
      },
      'Tolak',
    )

  return (
    <>
      <PageHeader
        title="Inbox"
        subtitle="Semua yang menunggu keputusan Anda: approval, task lewat tenggat, dan dokumen project yang belum lengkap."
        actions={
          <button className="btn hide-mobile" onClick={reload}>
            <RefreshCw size={16} /> Muat ulang
          </button>
        }
      />
      <div className="grid g3 mb">
        <Kpi label="Approval menunggu" value={counts.approval} icon={ShieldCheck} color="#E2A300" />
        <Kpi label="Task lewat tenggat" value={counts.task} icon={AlertTriangle} color="#C9372C" />
        <Kpi label="Dokumen kurang" value={counts.dokumen} icon={ClipboardList} color="#0C66E4" />
      </div>
      <div className="tabs" role="tablist">
        {INBOX_TABS.map((item) => (
          <button
            key={item.key}
            role="tab"
            aria-selected={tab === item.key}
            className={tab === item.key ? 'on' : ''}
            onClick={() => {
              setTab(item.key)
              onTabChange?.(item.key)
              router.push(item.key === 'semua' ? '/beranda/inbox' : `/beranda/inbox/${item.key}`)
            }}
          >
            {item.label}
            {item.key !== 'semua' ? <span className="mu"> ({counts[item.key as keyof InboxCounts]})</span> : null}
          </button>
        ))}
      </div>

      {sections.includes('approval') ? (
        <div className="mb">
          <Card title={tab === 'approval' ? 'Riwayat Approval' : 'Approval menunggu'} np action={<Link href="/laporan/approval">Lihat laporan →</Link>}>
            <ApprovalList rows={approvalRows} canDecide={canDecide && tab !== 'approval'} onApprove={approve} onReject={reject} />
          </Card>
        </div>
      ) : null}

      {sections.includes('task') ? (
        <div className="mb">
          <Card title="Task lewat tenggat" np action={<Link href="/project/mywork">Semua task →</Link>}>
            {items.filter((item) => item.kind === 'task').length ? (
              <table className="t">
                <tbody>
                  {items
                    .filter((item) => item.kind === 'task')
                    .map((item) => (
                      <tr key={item.id} style={{ cursor: 'pointer' }} onClick={() => router.push(item.href)}>
                        <td>
                          <b>{item.title}</b>
                          <div className="mu">{item.meta}</div>
                        </td>
                        <td className="nw dn fw">lewat tenggat</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : (
              <Empty title="Tidak ada task lewat tenggat" desc="Semua task masih dalam tenggat." icon={CheckCircle2} />
            )}
          </Card>
        </div>
      ) : null}

      {sections.includes('dokumen') ? (
        <Card title="Dokumen project belum lengkap" np>
          {items.filter((item) => item.kind === 'document').length ? (
            <table className="t">
              <tbody>
                {items
                  .filter((item) => item.kind === 'document')
                  .map((item) => (
                    <tr key={item.id} style={{ cursor: 'pointer' }} onClick={() => router.push(item.href)}>
                      <td>
                        <b>{item.title}</b>
                        <div className="mu">{item.meta}</div>
                      </td>
                      <td className="nw">
                        <Link href="/database/documents">Kelola</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty title="Semua dokumen lengkap" desc="Tidak ada project yang kekurangan QUO/PO/MSA/FAB." icon={CheckCircle2} />
            )}
          </Card>
        ) : null}
    </>
  )
}
