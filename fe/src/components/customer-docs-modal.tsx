'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Plus, Upload } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Badge, StatusBadge } from '@/components/atoms'
import { DocumentModal } from '@/components/document-modal'
import { FormModal } from '@/components/form'
import { DocumentUploadModal } from '@/components/document-upload-modal'
import { fmtDate, titleCase } from '@/lib/format'

/** Satu baris dokumen pada popup pelanggan. */
type DocListRow = {
  id: string
  number: string
  type: string
  status: string
  version: number
  date: string | null
  projectCode: string
  projectName: string
  workOrderNumber: string | null
  serviceName: string | null
  fileCount: number
}

type Group = { type: string; label: string; total: number; pending: number; lastDate: string | null; hasFiles: boolean }

type Page = { rows: DocListRow[]; total: number; page: number; pages: number }

const TABS = ['QUO', 'MSA', 'FAB', 'BAST'] as const
const PAGE_SIZE = 10

/**
 * Popup dokumen pelanggan dengan tab QUO / MSA / FAB / BAST.
 * Tiap tab memuat dokumen pelanggan tersebut, baik yang digenerate maupun diunggah.
 */
export function CustomerDocsModal({
  customerId,
  customerName,
  canEdit = false,
  onClose,
  onChange,
}: {
  customerId: string
  customerName: string
  canEdit?: boolean
  onClose: () => void
  onChange?: () => void
}) {
  const { toast } = useUI()
  const [tab, setTab] = useState<string>('QUO')
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Page | null>(null)
  const [openDoc, setOpenDoc] = useState<string | null>(null)
  const [genOpen, setGenOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [workOrders, setWorkOrders] = useState<{ id: string; number: string; category: string; serviceName: string }[]>([])
  const [tick, setTick] = useState(0)

  // Work order pelanggan ini: pilihan saat mengunggah berkas dokumen.
  useEffect(() => {
    if (workOrders.length) return
    api
      .get<{ rows: { id: string; number: string; category: string; serviceName: string }[] }>(`/api/work-orders${qs({ customerId, size: 200 })}`)
      .then((d) => setWorkOrders(d.rows))
      .catch(() => setWorkOrders([]))
  }, [customerId, workOrders.length])

  useEffect(() => {
    api
      .get<{ groups: Group[] }>(`/api/documents/by-customer${qs({ customerId })}`)
      .then((d) => setGroups(d.groups))
      .catch(() => setGroups([]))
  }, [customerId, tick])

  useEffect(() => {
    let alive = true
    setData(null)
    api
      .get<Page>(`/api/documents${qs({ customerId, type: tab, page, size: PAGE_SIZE })}`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ rows: [], total: 0, page: 1, pages: 1 }))
    return () => {
      alive = false
    }
  }, [customerId, tab, page, tick])

  const selectTab = (type: string) => {
    setTab(type)
    setPage(1)
  }

  const refresh = () => {
    setTick((n) => n + 1)
    onChange?.()
  }

  return (
    <div className="ov full show" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true" aria-label="Dokumen pelanggan">
        <div className="modal-form">
          <div className="mh">
            <div style={{ minWidth: 0 }}>
              <span className="mu" style={{ fontSize: 12 }}>
                Dokumen pelanggan · {customerId}
              </span>
              <h3 style={{ margin: 0 }}>{customerName}</h3>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {canEdit ? (
                <>
                  <button className="btn sm" onClick={() => setUploadOpen(true)}>
                    <Upload size={14} /> Upload
                  </button>
                  <button className="btn sm pri" onClick={() => setGenOpen(true)}>
                    <Plus size={14} /> Generate
                  </button>
                </>
              ) : null}
              <button className="ib" onClick={onClose} aria-label="Tutup">
                ×
              </button>
            </div>
          </div>

          <div className="mbd">
            <div className="tabs" style={{ marginBottom: 12 }}>
              {TABS.map((type) => {
                const group = groups?.find((g) => g.type === type)
                return (
                  <button key={type} className={tab === type ? 'on' : ''} onClick={() => selectTab(type)} type="button">
                    {type}
                    <span className="mu"> {group ? group.total : '…'}</span>
                    {group && group.pending ? <span className="cnt">{group.pending}</span> : null}
                  </button>
                )
              })}
            </div>

            {!data ? (
              <div className="row" style={{ justifyContent: 'center', padding: 40 }}>
                <Loader2 size={18} className="spin" />
              </div>
            ) : !data.rows.length ? (
              <div className="empty">
                <b>Belum ada dokumen {tab}</b>
                <div>{canEdit ? `Generate ${tab} atau unggah berkas yang sudah ditandatangani.` : `Dokumen ${tab} untuk pelanggan ini belum tersedia.`}</div>
                {canEdit ? (
                  <button className="btn pri sm" style={{ marginTop: 10 }} onClick={() => setGenOpen(true)}>
                    <Plus size={14} /> Generate {tab}
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <table className="t rows-card">
                  <thead>
                    <tr>
                      <th>Nomor</th>
                      <th>Project</th>
                      <th>Work order</th>
                      <th>Status</th>
                      <th>Lampiran</th>
                      <th>Tanggal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => (
                      <tr key={row.id} style={{ cursor: 'pointer' }} onClick={() => setOpenDoc(row.id)}>
                        <td>
                          <b>{row.number}</b>
                          <div className="mu" style={{ fontSize: 11.5 }}>v{row.version}</div>
                        </td>
                        <td className="mu">{row.projectCode}</td>
                        <td className="mu">{row.workOrderNumber || '—'}</td>
                        <td>
                          <StatusBadge status={row.status} label={titleCase(row.status)} />
                        </td>
                        <td>{row.fileCount ? <Badge label={`${row.fileCount} file`} color="blue" /> : <span className="mu">—</span>}</td>
                        <td className="nw">{fmtDate(row.date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.pages > 1 ? (
                  <div className="pg">
                    <span>
                      {data.total} dokumen {tab}
                    </span>
                    <div className="pgs">
                      <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Sebelumnya">
                        <ChevronLeft size={12} />
                      </button>
                      <span className="mu" style={{ fontSize: 12 }}>
                        {page} / {data.pages}
                      </span>
                      <button className="btn sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)} aria-label="Berikutnya">
                        <ChevronRight size={12} />
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>

          <div className="mf">
            <button className="btn pri" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>
      </div>

      <div className="ov-stack">
        {openDoc ? (
          <DocumentModal id={openDoc} canEdit={canEdit} canDelete={canEdit} onClose={() => setOpenDoc(null)} onChange={refresh} />
        ) : null}

        {uploadOpen ? (
          <DocumentUploadModal
            workOrders={workOrders}
            defaultType={tab === 'QUO' || tab === 'MSA' || tab === 'FAB' || tab === 'BAST' ? tab : 'BAST'}
            onClose={() => setUploadOpen(false)}
            onUploaded={(result) => {
              setUploadOpen(false)
              setTab(result.type)
              setPage(1)
              refresh()
            }}
          />
        ) : null}

        {genOpen ? (
          <div className="ov show">
            <div className="panel" role="dialog" aria-modal="true">
              <FormModal
                title={`Generate ${tab} — ${customerName}`}
                intro="Pilih nomor work order. Isi dokumen langsung diisi dari data work order dan templat."
                fields={[
                  { name: 'type', label: 'Tipe dokumen', type: 'select', value: tab, options: TABS.map((t) => ({ value: t, label: t })) },
                  {
                    name: 'workOrderId',
                    label: 'Nomor Work Order',
                    type: 'select',
                    required: true,
                    full: true,
                    options: workOrders.length
                      ? workOrders.map((wo) => ({ value: wo.id, label: `${wo.number} · ${wo.serviceName || wo.category}` }))
                      : [{ value: '', label: 'Pelanggan ini belum punya work order' }],
                  },
                  { name: 'note', label: 'Catatan', type: 'textarea', full: true, required: false },
                ]}
                submitLabel="Generate dokumen"
                onSubmit={async (values) => {
                  const result = await api.post<{ id: string; number: string }>('/api/documents/create', {
                    type: values.type,
                    workOrderId: values.workOrderId,
                    note: values.note || undefined,
                  })
                  toast('Dokumen digenerate', 'ok', result.number)
                  setGenOpen(false)
                  setTab(String(values.type))
                  setPage(1)
                  refresh()
                  setOpenDoc(result.id)
                }}
                onClose={() => setGenOpen(false)}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
