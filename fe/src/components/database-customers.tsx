'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, GitMerge, Plus } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Badge, Card, Empty, PageHeader, PageSkeleton, StatusBadge, Tabs } from '@/components/atoms'
import { RemoteTable, type Column } from '@/components/shell'
import { WorkOrderPopup } from '@/components/work-order-popup'
import { CustomerDocsModal } from '@/components/customer-docs-modal'
import { MergeCustomersModal } from '@/components/merge-customers-modal'
import { FormModal, useMeta } from '@/components/form'
import { can, fmtDate } from '@/lib/format'

/* ----------------------------- Customers ----------------------------- */

type CustomerRow = { id: string; customerId: string; name: string; alias: string | null; site: string | null; status: string; projectCount: number; serviceCount: number; activeServices: number }

export function CustomersView() {
  const { user } = useAuth()
  const searchParams = useSearchParams()
  // `?new=1` membuka form pelanggan baru dari menu Buat.
  const [addOpen, setAddOpen] = useState(searchParams.get('new') === '1')
  const meta = useMeta()
  const [mergeOpen, setMergeOpen] = useState(false)

  const columns: Column<CustomerRow>[] = [
    { key: 'customerId', title: 'Customer ID', value: (c) => c.customerId, render: (c) => <Link href={`/database/customer/${c.id}`}>{c.customerId}</Link> },
    { key: 'name', title: 'Nama Perusahaan', value: (c) => c.name, render: (c) => <><b>{c.name}</b>{c.alias ? <div className="mu">{c.alias}</div> : null}</> },
    { key: 'site', title: 'Site', value: (c) => c.site || '—' },
    { key: 'projects', title: 'Project', value: (c) => c.projectCount },
    { key: 'services', title: 'Layanan', value: (c) => c.serviceCount, render: (c) => `${c.serviceCount} (${c.activeServices} aktif)` },
    { key: 'status', title: 'Status', value: (c) => c.status, render: (c) => <StatusBadge status={c.status} /> },
  ]

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Data master pelanggan yang direferensikan oleh project, layanan (SID), dan work order."
        actions={
          <>
            {can(user?.role, 'Customers', 'update') ? (
              <button className="btn" onClick={() => setMergeOpen(true)}>
                <GitMerge size={16} /> Gabungkan CID
              </button>
            ) : null}
            <button className="btn pri" onClick={() => setAddOpen(true)}>
              <Plus size={16} /> Tambah Customer
            </button>
          </>
        }
      />
      <RemoteTable<CustomerRow>
        tableKey="customers"
        endpoint="/api/customers"
        columns={columns}
        idOf={(c) => c.id}
        searchPlaceholder="Cari nama, customer ID, alias…"
        filters={[
          { key: 'status', label: 'Status', options: ['Active', 'Dismantle', 'Suspend', 'Unknown'].map((s) => ({ value: s, label: s })) },
        ]}
        href={(c) => `/database/customer/${c.id}`}
        pageSize={15}
        emptyTitle="Tidak ada customer"
      />
      {addOpen && meta ? (
        <div className="ov show">
          <div className="panel" role="dialog" aria-modal="true">
            <NewCustomerModal meta={meta} onClose={() => setAddOpen(false)} />
          </div>
        </div>
      ) : null}
      {mergeOpen ? <MergeCustomersModal onClose={() => setMergeOpen(false)} /> : null}
      <div className="mu hide-sm" style={{ fontSize: 11.5, marginTop: 10 }}>
        Data pelanggan berasal dari sheet CLIENT dan WORK ORDER. Hak akses: {user?.role}.
      </div>
    </>
  )
}

function NewCustomerModal({ meta, onClose }: { meta: NonNullable<ReturnType<typeof useMeta>>; onClose: () => void }) {
  const { toast } = useUI()
  return (
    <FormModal
      title="Tambah Customer"
      fields={[
        { name: 'name', label: 'Nama perusahaan', required: true, full: true },
        { name: 'customerId', label: 'CID (Customer ID)', hint: 'Kunci pelanggan. CID yang sama = pelanggan yang sama (dipakai untuk menggabungkan data). Kosongkan untuk nomor otomatis.' },
        { name: 'alias', label: 'Alias / brand' },
        { name: 'site', label: 'Site', value: 'Jakarta' },
        { name: 'branchId', label: 'Branch', type: 'select', options: meta.branches.map((b) => ({ value: b.id, label: `${b.id} — ${b.city}` })) },
        { name: 'status', label: 'Status', type: 'select', value: 'Active', options: ['Active', 'Dismantle', 'Suspend'].map((s) => ({ value: s, label: s })) },
        { name: 'note', label: 'Catatan', type: 'textarea', full: true },
      ]}
      submitLabel="Simpan customer"
      onSubmit={async (values) => {
        const result = await api.post<{ id: string; merged?: boolean }>('/api/customers/create', {
          name: values.name,
          customerId: values.customerId || undefined,
          alias: values.alias,
          site: values.site,
          branchId: values.branchId,
          status: values.status,
          note: values.note,
        })
        toast(result.merged ? 'CID sudah terdaftar — data pelanggan dilengkapi' : 'Customer ditambahkan', result.merged ? 'warn' : 'ok')
        window.location.href = `/database/customer/${result.id}`
      }}
      onClose={onClose}
    />
  )
}

/* ----------------------------- Customer detail ----------------------------- */

type CustomerDetail = {
  id: string
  customerId: string
  name: string
  alias: string | null
  site: string | null
  status: string
  note: string | null
  projects: { id: string; code: string; status: string; progress: number; workOrders: number; activeWorkOrders: number; date: string | null }[]
  services: { id: string; sid: string; serviceId: string; serviceName: string; capacity: string | null; status: string; vlan: string | null; router: string | null; bgpNeighbor: string | null; asn: string | null; workOrderCount: number; openWorkOrders: number }[]
}

export function CustomerDetailView({ id, tab = 'overview' }: { id: string; tab?: string }) {
  const [data, setData] = useState<CustomerDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api
      .post<CustomerDetail>('/api/customers', { id })
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [id])
  if (error) return <Card><Empty title="Pelanggan tidak ditemukan" desc={error} /></Card>
  if (!data) return <PageSkeleton />

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'projects', label: `Project (${data.projects.length})` },
    { key: 'services', label: `Layanan (${data.services.length})` },
  ]

  return (
    <>
      <PageHeader
        title={
          <span className="row wrap" style={{ gap: 10 }}>
            {data.name} <StatusBadge status={data.status} />
          </span>
        }
        subtitle={`${data.customerId} · ${data.alias || '—'} · ${data.site || '—'}`}
        actions={
          <Link className="btn pri" href={`/project/workorders?new=1`}>
            <Plus size={16} /> Work Order
          </Link>
        }
      />
      <Tabs items={tabs} current={tab} href={(key) => `/database/customer/${data.id}/${key}`} />
      {tab === 'overview' ? (
        <div className="grid g12">
          <div className="s7">
            <Card title="Informasi Pelanggan">
              <dl className="dl">
                <dt>Customer ID</dt>
                <dd>{data.customerId}</dd>
                <dt>Nama</dt>
                <dd>{data.name}</dd>
                <dt>Alias</dt>
                <dd>{data.alias || '—'}</dd>
                <dt>Site</dt>
                <dd>{data.site || '—'}</dd>
                <dt>Status</dt>
                <dd><StatusBadge status={data.status} /></dd>
                <dt>Catatan</dt>
                <dd>{data.note || '—'}</dd>
              </dl>
            </Card>
          </div>
          <div className="s5">
            <Card title="Ringkasan">
              <div className="grid g3">
                <div>
                  <div className="mu">Project</div>
                  <b style={{ fontSize: 22 }}>{data.projects.length}</b>
                </div>
                <div>
                  <div className="mu">Layanan</div>
                  <b style={{ fontSize: 22 }}>{data.services.length}</b>
                </div>
                <div>
                  <div className="mu">Layanan aktif</div>
                  <b style={{ fontSize: 22 }}>{data.services.filter((s) => s.status === 'Active').length}</b>
                </div>
              </div>
            </Card>
          </div>
        </div>
      ) : null}
      {tab === 'projects' ? (
        <Card title="Project" np>
          {data.projects.length ? (
            <table className="t mtable">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Status</th>
                  <th>Work Order</th>
                  <th>Progress</th>
                  <th>Mulai</th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/project/detail/${p.id}/overview`}>{p.code}</Link>
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td>
                      {p.workOrders} <span className="mu">({p.activeWorkOrders} aktif)</span>
                    </td>
                    <td>{p.progress}%</td>
                    <td>{fmtDate(p.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="Belum ada project" desc="Buat work order untuk memulai project pelanggan ini." />
          )}
        </Card>
      ) : null}
      {tab === 'services' ? (
        <Card title="Layanan / SID" np>
          {data.services.length ? (
            <table className="t">
              <thead>
                <tr>
                  <th>SID</th>
                  <th>Jenis</th>
                  <th>Nama layanan</th>
                  <th>Kapasitas</th>
                  <th>VLAN</th>
                  <th>ASN</th>
                  <th>WO</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.services.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <b>{s.sid}</b>
                    </td>
                    <td>
                      <Badge label={s.serviceId} color="blue" />
                    </td>
                    <td>{s.serviceName}</td>
                    <td>{s.capacity || '—'}</td>
                    <td>{s.vlan || '—'}</td>
                    <td>{s.asn || '—'}</td>
                    <td>
                      {s.workOrderCount} <span className="mu">({s.openWorkOrders} aktif)</span>
                    </td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="Belum ada layanan" desc="Data SID pelanggan ini belum tercatat." />
          )}
        </Card>
      ) : null}
    </>
  )
}

/* ----------------------------- Documents ----------------------------- */

type DocRow = {
  id: string
  number: string
  type: string
  typeLabel: string
  status: string
  version: number
  date: string | null
  note: string | null
  projectCode: string
  site: string
  customerName: string
  workOrderId: string | null
  workOrderNumber: string | null
  category: string | null
  serviceName: string | null
}

/* ----------------------------- Documents ----------------------------- */

/** Baris daftar dokumen per pelanggan. */
type CustomerDocRow = {
  id: string
  customerId: string
  name: string
  site: string | null
  projectCount: number
  total: number
  pending: number
  lastDate: string | null
  types: { type: string; count: number }[]
}

type Page = {
  rows: CustomerDocRow[]
  total: number
  page: number
  pages: number
  summary: { customers: number; withDocs: number; total: number; pending: number }
}

const TYPES = ['QUO', 'MSA', 'FAB', 'BAST'] as const

export function DocumentsView() {
  const { user } = useAuth()
  const { toast } = useUI()
  const meta = useMeta()
  const [q, setQ] = useState('')
  const [onlyDocs, setOnlyDocs] = useState(false)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Page | null>(null)
  const [open, setOpen] = useState<CustomerDocRow | null>(null)
  const [genOpen, setGenOpen] = useState(false)
  const [tick, setTick] = useState(0)
  const canEdit = can(user?.role, 'Customers', 'update')
  const [workOrders, setWorkOrders] = useState<{ id: string; number: string; category: string; customerName: string; serviceName: string }[]>([])

  // Pilihan "Buat Dokumen" memakai nomor work order (sama seperti popup pelanggan).
  useEffect(() => {
    if (!genOpen || workOrders.length) return
    api
      .get<{ rows: { id: string; number: string; category: string; customerName: string; serviceName: string }[] }>('/api/work-orders?size=300')
      .then((d) => setWorkOrders(d.rows))
      .catch(() => setWorkOrders([]))
  }, [genOpen, workOrders.length])

  useEffect(() => {
    const timer = setTimeout(() => {
      setData(null)
      api
        .get<Page>(`/api/documents/by-customer${qs({ q, page, size: 15, withDocs: onlyDocs ? 1 : undefined })}`)
        .then(setData)
        .catch(() => setData({ rows: [], total: 0, page: 1, pages: 1, summary: { customers: 0, withDocs: 0, total: 0, pending: 0 } }))
    }, 250)
    return () => clearTimeout(timer)
  }, [q, page, onlyDocs, tick])

  return (
    <>
      <PageHeader
        title="Dokumen"
        subtitle="Pilih pelanggan untuk melihat dokumen QUO, MSA, FAB, dan BAST yang digenerate atau diunggah."
        actions={
          canEdit ? (
            <button className="btn pri" onClick={() => setGenOpen(true)}>
              <Plus size={16} /> Buat Dokumen
            </button>
          ) : null
        }
      />

      {data ? (
        <div className="row wrap" style={{ gap: 16, marginBottom: 12 }}>
          <span className="mu" style={{ fontSize: 12.5 }}>
            <b style={{ color: 'var(--tx)' }}>{data.summary.customers}</b> pelanggan ·{' '}
            <b style={{ color: 'var(--tx)' }}>{data.summary.withDocs}</b> punya dokumen ·{' '}
            <b style={{ color: 'var(--tx)' }}>{data.summary.total}</b> dokumen ·{' '}
            <b style={{ color: 'var(--tx)' }}>{data.summary.pending}</b> menunggu
          </span>
        </div>
      ) : null}

      <div className="tb">
        <input className="inp q" placeholder="Cari nama pelanggan, Customer ID, atau site…" value={q} onChange={(event) => { setQ(event.target.value); setPage(1) }} style={{ flex: '1 1 340px' }} />
        <span className="sp" />
        <label className="mu row" style={{ gap: 6, fontSize: 12.5 }}>
          <input type="checkbox" checked={onlyDocs} onChange={(event) => { setOnlyDocs(event.target.checked); setPage(1) }} />
          Hanya yang punya dokumen
        </label>
      </div>

      {!data ? (
        <PageSkeleton />
      ) : !data.rows.length ? (
        <div className="empty">
          <b>Tidak ada pelanggan</b>
          <div>Coba ubah kata kunci pencarian.</div>
        </div>
      ) : (
        <div className="tw">
          <table className="t mtable rows-card">
            <thead>
              <tr>
                <th>Pelanggan</th>
                {TYPES.map((type) => (
                  <th key={type} className="nw" style={{ textAlign: 'center' }}>{type}</th>
                ))}
                <th className="nw">Total</th>
                <th className="nw">Menunggu</th>
                <th className="nw">Terakhir</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.id} style={{ cursor: 'pointer' }} onClick={() => setOpen(row)}>
                  <td>
                    <b>{row.name}</b>
                    <div className="mu" style={{ fontSize: 11.5 }}>
                      {row.customerId} · {row.site || '—'}
                    </div>
                  </td>
                  {TYPES.map((type) => {
                    const count = row.types.find((t) => t.type === type)?.count || 0
                    return (
                      <td key={type} className="nw" style={{ textAlign: 'center' }}>
                        {count ? <Badge label={String(count)} color="blue" /> : <span className="mu">—</span>}
                      </td>
                    )
                  })}
                  <td className="nw"><b>{row.total}</b></td>
                  <td className="nw">{row.pending ? <Badge label={String(row.pending)} color="yellow" /> : <span className="mu">—</span>}</td>
                  <td className="nw mu">{row.lastDate ? fmtDate(row.lastDate) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pg">
            <span>
              Menampilkan {data.total ? (data.page - 1) * 15 + 1 : 0}–{Math.min(data.total, data.page * 15)} dari {data.total} pelanggan
            </span>
            <div className="pgs">
              <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Sebelumnya">
                <ChevronLeft size={12} />
              </button>
              {Array.from({ length: data.pages }, (_, i) => i + 1)
                .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 7)
                .map((p) => (
                  <button key={p} className={`btn sm ${p === page ? 'pri' : ''}`} onClick={() => setPage(p)}>
                    {p}
                  </button>
                ))}
              <button className="btn sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)} aria-label="Berikutnya">
                <ChevronRight size={12} />
              </button>
            </div>
          </div>
        </div>
      )}

      {open ? (
        <CustomerDocsModal
          key={open.customerId}
          customerId={open.customerId}
          customerName={open.name}
          canEdit={canEdit}
          onClose={() => setOpen(null)}
          onChange={() => setTick((n) => n + 1)}
        />
      ) : null}

      {genOpen ? (
        <div className="ov show" onMouseDown={(event) => event.target === event.currentTarget && setGenOpen(false)}>
          <div className="panel" role="dialog" aria-modal="true">
            <FormModal
              title="Buat Dokumen"
              fields={[
                { name: 'type', label: 'Tipe dokumen', type: 'select', required: true, options: ['QUO', 'MSA', 'FAB', 'BAST', 'PO', 'RPT'].map((t) => ({ value: t, label: t })) },
                {
                  name: 'workOrderId',
                  label: 'Nomor Work Order',
                  type: 'select',
                  required: true,
                  full: true,
                  options: workOrders.length
                    ? workOrders.map((wo) => ({ value: wo.id, label: `${wo.number} · ${wo.customerName} · ${wo.serviceName || wo.category}` }))
                    : [{ value: '', label: 'Memuat work order…' }],
                },
                { name: 'note', label: 'Catatan', type: 'textarea', full: true, required: false },
              ]}
              submitLabel="Generate dokumen"
              onSubmit={async (values) => {
                const result = await api.post<{ number: string }>('/api/documents/create', {
                  type: values.type,
                  workOrderId: values.workOrderId,
                  note: values.note || undefined,
                })
                toast('Dokumen digenerate', 'ok', result.number)
                setGenOpen(false)
                setTick((n) => n + 1)
              }}
              onClose={() => setGenOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </>
  )
}

void ChevronLeft
void ChevronRight
void qs
void useRouter
