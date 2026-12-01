'use client'

import { useCallback, useEffect, useState } from 'react'
import { BellRing, CheckCheck } from 'lucide-react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Badge, Card, Empty } from '@/components/atoms'

type NotificationRow = { id: string; kind: string; title: string; body: string | null; read: boolean; date: string }

const KIND_LABEL: Record<string, string> = {
  'task-overdue': 'Task overdue',
  'approval-requested': 'Approval baru',
  'approval-decided': 'Approval diputus',
  'doc-missing': 'Dokumen kurang',
  'sync-failed': 'Sync gagal',
}

/** Panel notifikasi nyata dari /api/notifications (bukan daftar statis). */
export function NotificationsCard() {
  const { toast } = useUI()
  const [rows, setRows] = useState<NotificationRow[] | null>(null)
  const [unread, setUnread] = useState(0)

  const load = useCallback(() => {
    api
      .get<{ rows: NotificationRow[]; unread: number }>('/api/notifications?size=8')
      .then((data) => {
        setRows(data.rows)
        setUnread(data.unread ?? data.rows.filter((row) => !row.read).length)
      })
      .catch(() => setRows([]))
  }, [])

  useEffect(load, [load])

  const markAll = async () => {
    try {
      await api.patch('/api/notifications', { all: true })
      toast('Semua notifikasi ditandai dibaca', 'ok')
      load()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal', 'err')
    }
  }

  return (
    <Card
      title={
        <span className="row" style={{ gap: 8 }}>
          <BellRing size={16} /> Notifikasi
        </span>
      }
      action={
        <button className="btn sm" onClick={markAll} disabled={!unread}>
          <CheckCheck size={12} /> Tandai dibaca
        </button>
      }
    >
      <div className="srow" style={{ paddingBottom: 8 }}>
        <div>Belum dibaca</div>
        <Badge label={String(unread)} color={unread ? 'yellow' : 'gray'} />
      </div>
      {rows === null ? (
        <div className="mu">Memuat…</div>
      ) : rows.length ? (
        rows.slice(0, 6).map((row) => (
          <div className="srow" key={row.id}>
            <div>
              {row.title}
              <small>{KIND_LABEL[row.kind] || row.kind} · {row.date}</small>
            </div>
            {row.read ? <Badge label="dibaca" color="gray" /> : <Badge label="baru" color="blue" />}
          </div>
        ))
      ) : (
        <Empty title="Belum ada notifikasi" desc="Notifikasi muncul dari approval dan task lewat tenggat." />
      )}
    </Card>
  )
}
