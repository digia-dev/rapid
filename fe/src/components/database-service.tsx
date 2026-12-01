'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Building2, MapPin, Plus } from 'lucide-react'
import { api } from '@/lib/api'
import { Badge, Card, Empty, PageHeader, PageSkeleton, StatusBadge, Tabs } from '@/components/atoms'

type Options = {
  customers: { id: string; name: string; customerId: string; status: string }[]
  sidOptions: { sid: string; customerId: string; serviceName: string; capacity: string | null; status: string; cid: string; customerName: string; projectId: string }[]
  branches: { id: string; city: string; name: string }[]
  statuses: { id: string; name: string; color: string }[]
  catalog: { id: string; name: string; productId: string; bandwidth: string; description: string; status: string; instanceCount: number }[]
  products: { id: string; name: string }[]
}

export function ServiceView({ tab = 'catalog' }: { tab?: string }) {
  const [data, setData] = useState<Options | null>(null)
  useEffect(() => {
    api.get<Options>('/api/options').then(setData).catch(() => setData(null))
  }, [])
  if (!data) return <PageSkeleton />
  // SID dikirim lewat `sidOptions`; nama pelanggan sudah disertakan per baris.
  const instances = data.sidOptions || []
  const customerName = (row: { customerId: string; customerName?: string }) => row.customerName || data.customers.find((c) => c.id === row.customerId || c.customerId === row.customerId)?.name || '—'

  return (
    <>
      <PageHeader title="Layanan" subtitle="Katalog layanan Rapid Network dan layanan pelanggan (SID) dari data komersial." />
      <Tabs
        items={[
          { key: 'catalog', label: 'Katalog Layanan' },
          { key: 'instances', label: `Layanan Pelanggan (${instances.length})` },
          { key: 'products', label: 'Produk' },
        ]}
        current={tab}
        href={(key) => `/database/service/${key}`}
      />
      {tab === 'catalog' ? (
        <Card title="Katalog Layanan" np>
          <table className="t">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama Layanan</th>
                <th>Produk</th>
                <th>Bandwidth</th>
                <th>Deskripsi</th>
                <th>Layanan aktif</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.catalog.map((s) => (
                <tr key={s.id}>
                  <td><b>{s.id}</b></td>
                  <td>{s.name}</td>
                  <td><Badge label={s.productId} color="blue" /></td>
                  <td className="nw">{s.bandwidth}</td>
                  <td className="mu" style={{ maxWidth: 420 }}>{s.description}</td>
                  <td>{s.instanceCount}</td>
                  <td><StatusBadge status={s.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      {tab === 'products' ? (
        <div className="grid g3">
          {data.products.map((p) => (
            <Card key={p.id} title={p.name}>
              <div className="mu">Kode produk {p.id}</div>
              <div style={{ marginTop: 8 }}>
                {data.catalog
                  .filter((s) => s.productId === p.id)
                  .map((s) => (
                    <div key={s.id} className="srow">
                      <div>
                        <b>{s.id}</b> <span className="mu">{s.name}</span>
                      </div>
                      <Badge label={`${s.instanceCount} SID`} color="gray" />
                    </div>
                  ))}
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === 'instances' ? (
        <div className="tw">
          <table className="t">
            <thead>
              <tr>
                <th>SID</th>
                <th>Pelanggan</th>
                <th>CID</th>
                <th>Nama layanan</th>
                <th>Kapasitas</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {instances.slice(0, 600).map((s) => (
                <tr key={s.sid}>
                  <td className="nw"><b>{s.sid}</b></td>
                  <td>{customerName(s)}</td>
                  <td><Badge label={s.cid || '—'} color="blue" /></td>
                  <td>{s.serviceName}</td>
                  <td>{s.capacity || '—'}</td>
                  <td>{s.status || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  )
}

export function BranchesView() {
  const [data, setData] = useState<Options | null>(null)
  const [projects, setProjects] = useState<{ rows: { customer: { id: string }; branch: string | null; workOrderCount: number; serviceCount: number }[] } | null>(null)
  useEffect(() => {
    api.get<Options>('/api/options').then(setData).catch(() => setData(null))
    api.get<{ rows: { customer: { id: string }; branch: string | null; workOrderCount: number; serviceCount: number }[] }>('/api/projects?size=200').then(setProjects).catch(() => setProjects(null))
  }, [])
  if (!data) return <PageSkeleton />
  const byBranch = (city: string) => (projects?.rows || []).filter((p) => p.branch === city)

  return (
    <>
      <PageHeader title="Branches" subtitle="Head office, kantor cabang, dan site operasional Rapid Network." />
      <div className="grid g3 mb">
        {data.branches.map((b) => {
          const list = byBranch(b.city)
          return (
            <div className="card" key={b.id}>
              <div className="cb">
                <div className="row">
                  <Building2 size={20} />
                  <b style={{ fontSize: 15 }}>{b.city}</b>
                  <span className="sp" />
                  <Badge label={b.id} color="blue" />
                </div>
                <div className="mu" style={{ margin: '6px 0 10px' }}>{b.name}</div>
                <dl className="dl">
                  <dt>Kode branch</dt>
                  <dd>{b.id}</dd>
                  <dt>Project</dt>
                  <dd>{list.length}</dd>
                  <dt>Work order</dt>
                  <dd>{list.reduce((n, p) => n + p.workOrderCount, 0)}</dd>
                  <dt>Layanan</dt>
                  <dd>{list.reduce((n, p) => n + p.serviceCount, 0)}</dd>
                </dl>
              </div>
            </div>
          )
        })}
      </div>
      <div className="note hide-sm">
        <MapPin size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> Branch diambil dari profil perusahaan (Compro Rapid Network 2026). Data transaksi utama saat ini tercatat pada branch Jakarta (3174).
      </div>
    </>
  )
}

export function VendorsView() {
  const [rows, setRows] = useState<{ code: string; name: string }[] | null>(null)
  useEffect(() => {
    api
      .get<{ products: { id: string; name: string }[] }>('/api/settings')
      .then(() => setRows(null))
      .catch(() => setRows(null))
    setRows([
      { code: 'RPD', name: 'Internal — Rapid Network' },
      { code: 'FMI', name: 'Remala' },
      { code: 'THC', name: 'Trans Hybrid Communication' },
      { code: 'RDC', name: 'Rapid Data Center' },
      { code: 'GYT', name: 'Gayatri' },
      { code: 'JDP', name: 'Jembatan Data Pangrango' },
      { code: 'TIS', name: 'Trans Indonesia Superkoridor' },
    ])
  }, [])
  if (!rows) return <PageSkeleton />
  return (
    <>
      <PageHeader title="Vendor" subtitle="Kode vendor yang dipakai pada data work order komersial (transport / interkoneksi)." />
      <Card title="Vendor / Kode Vendor" np>
        <table className="t">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama Vendor</th>
              <th>Kategori</th>
              <th>Work Order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.code}>
                <td><b>{v.code}</b></td>
                <td>{v.name}</td>
                <td><Badge label="Transport / Interkoneksi" color="purple" /></td>
                <td><Link href={`/project/workorders`}>lihat</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="note hide-sm" style={{ marginTop: 12 }}>
        Data seed <code>WORK ORDER</code> tidak mengisi kolom Vendor Code — daftar kode vendor diambil dari tabel referensi DATA (Vendor Code / Vendor Name).
      </div>
      <div className="mu hide-sm" style={{ marginTop: 10, fontSize: 12 }}>
        <Plus size={12} /> Vendor baru dapat ditambahkan via API <code>POST /api/assets/create</code>? Bukan — vendor dikelola di backend (prisma).
      </div>
      <Empty title="" desc="" />
    </>
  )
}
