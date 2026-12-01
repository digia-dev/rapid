'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus, Wrench } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Badge, Empty, PageHeader, PageSkeleton } from '@/components/atoms'
import { FormModal, useMeta } from '@/components/form'
import { can, fmtDate, idr } from '@/lib/format'

type AssetRow = {
  id: string
  code: string
  name: string
  category: string
  brand: string | null
  model: string | null
  serial: string | null
  branch: string | null
  location: string | null
  condition: string | null
  status: string
  value: number | null
  workOrderNumber: string | null
  projectCode: string | null
  customerName: string | null
  holder: string | null
  acquiredAt: string | null
  statusLabel: string
}

export function AssetsView() {
  const { user } = useAuth()
  const { toast, askReason } = useUI()
  const [data, setData] = useState<{ rows: AssetRow[]; summary: { total: number; available: number; assigned: number; maintenance: number; totalValue: number } } | null>(null)
  const [status, setStatus] = useState('')
  const [tick, setTick] = useState(0)
  const [addOpen, setAddOpen] = useState(false)
  const meta = useMeta()

  useEffect(() => {
    api
      .get<{ rows: AssetRow[]; summary: { total: number; available: number; assigned: number; maintenance: number; totalValue: number } }>(`/api/assets?status=${status}`)
      .then(setData)
      .catch(() => setData(null))
  }, [status, tick])

  const canManage = can(user?.role, 'Assets', 'update')

  const action = async (asset: AssetRow, actionName: 'maintenance' | 'available' | 'move') => {
    const run = async (note?: string) => {
      try {
        if (actionName === 'move') {
          const options = meta?.branches || []
          const target = window.prompt(`Branch tujuan (kode): ${options.map((b) => `${b.id}=${b.city}`).join(', ')}`, options.find((b) => b.city !== asset.branch)?.id || '')
          if (!target) return
          await api.patch('/api/assets/create', { id: asset.id, branchId: target, note: note || 'Mutasi branch' })
        } else {
          await api.patch('/api/assets/create', { id: asset.id, action: actionName, note })
        }
        toast('Aset diperbarui', 'ok', asset.code)
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Gagal memperbarui aset', 'err')
      }
      setTick((n) => n + 1)
    }
    if (actionName === 'maintenance' || actionName === 'move') askReason('Alasan perubahan aset', (reason) => run(reason))
    else run()
  }

  if (!data) return <PageSkeleton />

  return (
    <>
      <PageHeader
        title="Aset"
        subtitle="Register perangkat dan material yang dipakai pada delivery (router, ONT, tools, patch cord, dsb)."
        actions={
          canManage ? (
            <button className="btn pri" onClick={() => setAddOpen(true)}>
              <Plus size={16} /> Aset Baru
            </button>
          ) : null
        }
      />
      <div className="grid g4 mb">
        <div className="kpi">
          <div className="top"><span>Total Aset</span></div>
          <div className="n">{data.summary.total}</div>
          <div className="tr">terdaftar</div>
        </div>
        <div className="kpi">
          <div className="top"><span>Tersedia</span></div>
          <div className="n">{data.summary.available}</div>
          <div className="tr">di gudang</div>
        </div>
        <div className="kpi">
          <div className="top"><span>Terpasang</span></div>
          <div className="n">{data.summary.assigned}</div>
          <div className="tr">di site pelanggan</div>
        </div>
        <div className="kpi">
          <div className="top"><span>Nilai Aset</span></div>
          <div className="n" style={{ fontSize: 20 }}>{idr(data.summary.totalValue)}</div>
          <div className="tr">estimasi</div>
        </div>
      </div>
      <div className="tb">
        <select className="inp" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status: Semua</option>
          {['available', 'assigned', 'maintenance'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span className="sp" />
        <Link className="btn" href="/laporan/asset">
          Laporan aset →
        </Link>
      </div>
      <div className="tw">
        <table className="t mtable">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama</th>
              <th>Kategori</th>
              <th>Serial</th>
              <th>Branch</th>
              <th>Pemegang</th>
              <th>Work Order</th>
              <th>Status</th>
              <th>Nilai</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((a) => (
              <tr key={a.id}>
                <td className="nw"><b>{a.code}</b></td>
                <td>
                  {a.name}
                  <div className="mu">{a.brand} {a.model}</div>
                </td>
                <td>{a.category}</td>
                <td className="mu">{a.serial || '—'}</td>
                <td>{a.branch || '—'}</td>
                <td>{a.holder || <span className="mu">—</span>}</td>
                <td>{a.workOrderNumber || <span className="mu">—</span>}</td>
                <td><Badge label={a.statusLabel} color={a.status === 'available' ? 'green' : a.status === 'assigned' ? 'solid' : 'yellow'} /></td>
                <td className="nw">{idr(a.value)}</td>
                <td>
                  {canManage ? (
                    <div className="row" style={{ gap: 4 }}>
                      {a.status !== 'maintenance' ? (
                        <button className="btn sm" onClick={() => action(a, 'maintenance')} title="Kirim maintenance">
                          <Wrench size={12} />
                        </button>
                      ) : null}
                      <button className="btn sm" onClick={() => action(a, 'available')}>
                        Tersedia
                      </button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows.length ? <Empty title="Belum ada aset" desc="Tambahkan aset untuk melacak perangkat yang dipakai pada work order." /> : null}
      </div>
      <div className="mu" style={{ fontSize: 11.5, marginTop: 8 }}>
        Aset terdaftar: {data.rows.filter((a) => a.acquiredAt).map((a) => fmtDate(a.acquiredAt)).slice(0, 3).join(', ')}
      </div>
      {addOpen && meta ? (
        <div className="ov show">
          <div className="panel" role="dialog" aria-modal="true">
            <FormModal
              title="Aset Baru"
              fields={[
                { name: 'name', label: 'Nama aset', required: true, full: true },
                { name: 'category', label: 'Kategori', required: true, value: 'Network' },
                { name: 'brand', label: 'Brand' },
                { name: 'model', label: 'Model' },
                { name: 'serial', label: 'Nomor seri' },
                { name: 'branchId', label: 'Branch', type: 'select', options: meta.branches.map((b) => ({ value: b.id, label: `${b.id} — ${b.city}` })) },
                { name: 'location', label: 'Lokasi', value: 'Gudang' },
                { name: 'value', label: 'Nilai (IDR)', type: 'number' },
              ]}
              submitLabel="Simpan aset"
              onSubmit={async (values) => {
                await api.post('/api/assets/create', { ...values, value: values.value ? Number(values.value) : undefined })
                toast('Aset terdaftar')
                setAddOpen(false)
                setTick((n) => n + 1)
              }}
              onClose={() => setAddOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </>
  )
}
