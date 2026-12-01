'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowDownUp, PlugZap } from 'lucide-react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Badge, Card, Empty } from '@/components/atoms'

/** Kartu Integrasi Spreadsheet/AppScript — memakai endpoint /api/integrations/sheets. */

type SheetsState = { spreadsheetId: string; authenticated: boolean; status: string; note: string }
type SyncLogRow = { id: string; entity: string; direction: string; status: string; applied: number; skipped: number; conflicts: number; message: string; at: string }

const ENTITIES = ['work_order', 'task', 'document', 'customer', 'asset', 'vendor']

export function SheetsIntegrationCard() {
  const { toast } = useUI()
  const [state, setState] = useState<SheetsState | null>(null)
  const [id, setId] = useState('')
  const [entity, setEntity] = useState(ENTITIES[0])
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<SyncLogRow[] | null>(null)

  const load = useCallback(() => {
    api
      .get<SheetsState>('/api/integrations/sheets')
      .then((data) => {
        setState(data)
        setId(data.spreadsheetId || '')
      })
      .catch(() => setState(null))
    api
      .get<{ rows: SyncLogRow[] }>('/api/integrations/sheets/log')
      .then((data) => setLog(data.rows))
      .catch(() => setLog([]))
  }, [])

  useEffect(load, [load])

  const run = async (label: string, work: () => Promise<string>) => {
    setBusy(true)
    try {
      toast(label, 'ok', await work())
      load()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Spreadsheet / AppScript">
      <div className="fld">
        <label>Spreadsheet ID</label>
        <input className="fi" value={id} onChange={(event) => setId(event.target.value)} placeholder="1AbC…" />
      </div>
      <div className="srow">
        <div>
          Status
          <small>{(state?.authenticated ? 'Terautentikasi' : state?.status) || '—'}</small>
        </div>
        <Badge label={state?.authenticated ? 'Tersambung' : 'Belum OAuth'} color={state?.authenticated ? 'green' : 'yellow'} />
      </div>
      <div className="fld" style={{ marginTop: 8 }}>
        <label>Entitas</label>
        <select className="fi" value={entity} onChange={(event) => setEntity(event.target.value)}>
          {ENTITIES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
        <button
          className="btn"
          disabled={busy}
          onClick={() => run('Spreadsheet ID disimpan', async () => {
            await api.patch('/api/integrations/sheets', { spreadsheetId: id })
            return id || 'kosong'
          })}
        >
          <PlugZap size={16} /> Test koneksi
        </button>
        <button
          className="btn pri"
          disabled={busy}
          onClick={() =>
            run('Ekspor siap', async () => {
              const data = await api.get<{ rows: unknown[]; columns: unknown[] }>(`/api/integrations/sheets/export?entity=${entity}`)
              return `${data.rows.length} baris · ${data.columns.length} kolom`
            })
          }
        >
          <ArrowDownUp size={16} /> Sync sekarang
        </button>
      </div>
      <div className="note" style={{ marginTop: 10 }}>
        {state?.note || 'Data dikirim/diterima lewat Apps Script (kolom __id, __syncedAt, __status).'}
      </div>
      <h4 style={{ margin: '14px 0 6px' }}>Log sinkronisasi</h4>
      {log === null ? (
        <div className="mu">Memuat…</div>
      ) : log.length ? (
        log.slice(0, 6).map((row) => (
          <div className="row" key={row.id} style={{ padding: '4px 0', gap: 8 }}>
            <Badge label={row.direction} color={row.direction === 'import' ? 'purple' : 'blue'} />
            <span className="sp">{row.entity}</span>
            <span className="mu" style={{ fontSize: 11.5 }}>
              {row.applied} diterapkan · {row.conflicts} konflik · {new Date(row.at).toLocaleString('id-ID')}
            </span>
          </div>
        ))
      ) : (
        <Empty title="Belum ada sinkronisasi" desc="Jalankan Sync sekarang untuk mencatat log." />
      )}
    </Card>
  )
}
