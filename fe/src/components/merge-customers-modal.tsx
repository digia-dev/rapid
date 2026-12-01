'use client'

import { useEffect, useMemo, useState } from 'react'
import { GitMerge } from 'lucide-react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'

type CustomerRow = { id: string; customerId: string; name: string; site: string | null; projectCount: number; serviceCount: number }

/**
 * Penggabungan pelanggan duplikat. CID adalah kunci pelanggan, jadi hanya baris
 * dengan CID yang sama yang boleh digabung; data anak dipindahkan ke pelanggan utama.
 */
export function MergeCustomersModal({ onClose }: { onClose: () => void }) {
  const { toast } = useUI()
  const [rows, setRows] = useState<CustomerRow[]>([])
  const [q, setQ] = useState('')
  const [keepId, setKeepId] = useState('')
  const [mergeIds, setMergeIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api
      .get<{ rows: CustomerRow[] }>('/api/customers?size=500')
      .then((d) => setRows(d.rows))
      .catch(() => setRows([]))
  }, [])

  const keep = rows.find((r) => r.id === keepId) || null
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter((r) => !needle || `${r.name} ${r.customerId}`.toLowerCase().includes(needle))
  }, [rows, q])

  // Hanya CID yang sama dengan pelanggan utama yang bisa dipilih.
  const candidates = keep ? rows.filter((r) => r.customerId === keep.customerId && r.id !== keep.id) : []

  const toggle = (id: string) => setMergeIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))

  const submit = async () => {
    if (!keep) {
      toast('Pilih pelanggan utama', 'err')
      return
    }
    if (!mergeIds.length) {
      toast('Pilih pelanggan duplikat', 'err')
      return
    }
    setBusy(true)
    try {
      const result = await api.post<{ merged: number }>('/api/customers/merge', { keepId: keep.id, mergeIds })
      toast('Pelanggan digabungkan', 'ok', `${result.merged} pelanggan dipindahkan ke CID ${keep.customerId}`)
      onClose()
      window.location.reload()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal menggabungkan', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ov show" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true" aria-label="Gabungkan pelanggan berdasarkan CID" style={{ maxWidth: 880 }}>
        <div className="mh">
          <div>
            <h3 style={{ margin: 0 }}>Gabungkan Pelanggan (CID)</h3>
            <div className="mu" style={{ fontSize: 12.5 }}>
              CID adalah kunci pelanggan: satu CID = satu pelanggan. Pilih pelanggan utama, lalu pelanggan duplikat dengan CID yang sama.
            </div>
          </div>
          <button className="ib" onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </div>
        <div className="mbd">
          <div className="fld" style={{ marginBottom: 10 }}>
            <label htmlFor="merge-search">Cari pelanggan utama (nama atau CID)</label>
            <input id="merge-search" className="fi" value={q} onChange={(event) => { setQ(event.target.value); setMergeIds([]) }} placeholder="mis. PT TRANS LINK atau 31740169" />
          </div>

          {!keep ? (
            <div className="tw" style={{ maxHeight: 320, overflow: 'auto' }}>
              <table className="t">
                <thead>
                  <tr>
                    <th>CID</th>
                    <th>Nama</th>
                    <th>Site</th>
                    <th>Project</th>
                    <th>Layanan</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 40).map((r) => (
                    <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setKeepId(r.id)}>
                      <td className="nw"><span className="code-chip">{r.customerId}</span></td>
                      <td><b>{r.name}</b></td>
                      <td>{r.site || '—'}</td>
                      <td>{r.projectCount}</td>
                      <td>{r.serviceCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <div className="note" style={{ marginBottom: 12 }}>
                Pelanggan utama: <b>{keep.name}</b> · <span className="code-chip">{keep.customerId}</span>{' '}
                <button className="btn sm" onClick={() => { setKeepId(''); setMergeIds([]) }} style={{ marginLeft: 8 }}>
                  Ganti
                </button>
              </div>
              {candidates.length ? (
                <div className="tw" style={{ maxHeight: 300, overflow: 'auto' }}>
                  <table className="t">
                    <thead>
                      <tr>
                        <th style={{ width: 40 }}></th>
                        <th>Nama duplikat</th>
                        <th>Site</th>
                        <th>Project</th>
                        <th>Layanan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidates.map((r) => (
                        <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => toggle(r.id)}>
                          <td>
                            <input type="checkbox" checked={mergeIds.includes(r.id)} readOnly aria-label={`Pilih ${r.name}`} />
                          </td>
                          <td><b>{r.name}</b></td>
                          <td>{r.site || '—'}</td>
                          <td>{r.projectCount}</td>
                          <td>{r.serviceCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="note">
                  Tidak ada pelanggan lain dengan CID {keep.customerId}. Pelanggan dengan CID berbeda tidak dapat digabung.
                </div>
              )}
            </>
          )}
        </div>
        <div className="mf">
          <span className="sp" />
          <button className="btn" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button className="btn pri" onClick={submit} disabled={busy || !keep || !mergeIds.length}>
            <GitMerge size={14} /> {busy ? 'Menggabungkan…' : `Gabungkan${mergeIds.length ? ` (${mergeIds.length})` : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
