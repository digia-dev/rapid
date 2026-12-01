'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Badge, StatusBadge } from '@/components/atoms'
import { FormModal } from '@/components/form'
import { fmtDate, fmtDateTime, titleCase } from '@/lib/format'

export type DocFileRow = { id: string; name: string; mime: string; size: number; uploadedBy: string; at: string }

export type DocumentRowFull = {
  id: string
  number: string
  type: string
  typeLabel: string
  status: string
  version: number
  date: string | null
  note: string | null
  text?: string
  fileCount?: number
  projectId?: string
  projectCode: string
  projectName: string
  site: string
  customerName: string
  workOrderId: string | null
  workOrderNumber: string | null
  category: string | null
  serviceName: string | null
  sid: string | null
  creator: string | null
}

type DocDetail = DocumentRowFull & { files: DocFileRow[]; text: string }

const STATUS_OPTIONS = ['draft', 'pending', 'issued', 'selesai', 'batal']
const MAX_BYTES = 6 * 1024 * 1024
const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx'

/** Tipe dokumen yang tidak punya templat PDF khusus memakai dokumen umum. */
const HAS_TEMPLATE = ['FAB', 'BAST', 'MSA']

function kb(size: number): string {
  return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`
}

/**
 * Popup dokumen dua panel (seperti pratinjau cetak):
 * kiri = pratinjau PDF dokumen, kanan = detail, lampiran, dan aksi.
 */
export function DocumentModal({
  id,
  canEdit,
  canDelete,
  onClose,
  onChange,
}: {
  id: string
  canEdit: boolean
  canDelete: boolean
  onClose: () => void
  onChange?: () => void
}) {
  const { toast, askReason } = useUI()
  const [doc, setDoc] = useState<DocDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [genType, setGenType] = useState<string | null>(null)
  const [preview, setPreview] = useState<DocFileRow | null>(null)
  const [viewUrl, setViewUrl] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = () => {
    api
      .get<DocDetail>(`/api/documents/${id}`)
      .then((data) => {
        setDoc(data)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    return () => {
      if (viewUrl) URL.revokeObjectURL(viewUrl)
    }
  }, [viewUrl])

  // Pratinjau langsung dari PDF hasil generate (endpoint /pdf?preview=1).
  const pdfUrl = useMemo(
    () => (doc && HAS_TEMPLATE.includes(doc.type) ? `/api/documents/${id}/pdf?preview=1&v=${reload}` : null),
    [doc, id, reload],
  )

  const usedTypes = useMemo(() => {
    if (!doc) return []
    return ['MSA', 'FAB', 'BAST', 'QUO', 'PO'].filter((type) => type !== doc.type)
  }, [doc])

  const upload = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_BYTES) {
      toast('File terlalu besar', 'err', 'Maksimal 6 MB')
      return
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Gagal membaca file'))
        reader.readAsDataURL(file)
      })
      await api.post(`/api/documents/${id}/files`, { name: file.name, dataUrl })
      toast('File diunggah', 'ok', file.name)
      load()
      onChange?.()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengunggah file', 'err')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeFile = (file: DocFileRow) =>
    askReason(`Hapus lampiran ${file.name}`, async (reason) => {
      try {
        await api.delete(`/api/documents/${id}/files/${file.id}`)
        toast('Lampiran dihapus', 'ok', `${file.name} — ${reason}`)
        setPreview(null)
        load()
        onChange?.()
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Gagal menghapus lampiran', 'err')
      }
    }, 'Hapus')

  const openFile = async (file: DocFileRow) => {
    try {
      const response = await fetch(`/api/documents/${id}/files/${file.id}`, { credentials: 'same-origin' })
      if (!response.ok) throw new Error('Gagal membuka file')
      const blob = await response.blob()
      if (viewUrl) URL.revokeObjectURL(viewUrl)
      setViewUrl(URL.createObjectURL(blob))
      setPreview(file)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuka file', 'err')
    }
  }

  const downloadFile = async (file: DocFileRow) => {
    try {
      const response = await fetch(`/api/documents/${id}/files/${file.id}`, { credentials: 'same-origin' })
      if (!response.ok) throw new Error('Gagal mengunduh file')
      const blob = await response.blob()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = file.name
      document.body.appendChild(link)
      link.click()
      setTimeout(() => {
        link.remove()
        URL.revokeObjectURL(link.href)
      }, 500)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengunduh', 'err')
    }
  }

  const removeDoc = () =>
    askReason(`Hapus dokumen ${doc?.number || ''}`, async (reason) => {
      try {
        await api.delete(`/api/documents/${id}`, { reason })
        toast('Dokumen dihapus', 'ok', doc?.number)
        onChange?.()
        onClose()
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Gagal menghapus dokumen', 'err')
      }
    }, 'Hapus')

  return (
    <div className="ov full show" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="panel doc-split" role="dialog" aria-modal="true" aria-label="Detail dokumen">
        <div className="modal-form">
          <div className="mh">
            <div style={{ minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 8, marginBottom: 4 }}>
                <span className="code-chip">{doc?.number || id}</span>
                {doc ? <Badge label={doc.type} color="blue" /> : null}
                {doc ? <StatusBadge status={doc.status} label={titleCase(doc.status)} /> : null}
                <span className="mu" style={{ fontSize: 12 }}>v{doc?.version || 1}</span>
              </div>
              <h3 style={{ margin: 0 }}>{doc ? doc.projectName : 'Memuat dokumen…'}</h3>
            </div>
            <button className="ib" onClick={onClose} aria-label="Tutup">
              ×
            </button>
          </div>

          <div className="mbd doc-body">
            {/* Kiri: pratinjau dokumen seperti saat print */}
            <section className="doc-preview" aria-label="Pratinjau dokumen">
              <div className="doc-preview-bar">
                <span className="mu" style={{ fontSize: 12 }}>Pratinjau {doc?.type || 'dokumen'}</span>
                <span className="sp" />
                <button className="btn sm" onClick={() => setReload((n) => n + 1)} title="Muat ulang pratinjau">
                  <RefreshCw size={13} />
                </button>
                {pdfUrl ? (
                  <a className="btn sm" href={`/api/documents/${id}/pdf`} target="_blank" rel="noreferrer">
                    <Download size={13} /> PDF
                  </a>
                ) : null}
              </div>
              <div className="doc-paper">
                {error ? (
                  <div className="empty">
                    <b>Gagal memuat dokumen</b>
                    <div>{error}</div>
                  </div>
                ) : !doc ? (
                  <div className="row" style={{ justifyContent: 'center', padding: 40 }}>
                    <Loader2 size={18} className="spin" />
                  </div>
                ) : pdfUrl ? (
                  <>
                    <iframe src={pdfUrl} title={`Pratinjau ${doc.number}`} />
                    <div className="mu doc-preview-hint">
                      Pratinjau kosong? Buka <a href={pdfUrl} target="_blank" rel="noreferrer">dokumen PDF</a> di tab baru.
                    </div>
                  </>
                ) : doc.text ? (
                  <div className="paper doc-text">{doc.text}</div>
                ) : (
                  <div className="empty">
                    <b>Dokumen belum punya isi</b>
                    <div>Isi lewat Edit, unggah berkas, atau generate PDF.</div>
                  </div>
                )}
              </div>
            </section>

            {/* Kanan: detail, lampiran, aksi */}
            <aside className="doc-side">
              {doc ? (
                <>
                  <dl className="dl" style={{ marginTop: 0 }}>
                    <dt>Pelanggan</dt>
                    <dd>{doc.customerName}</dd>
                    <dt>Project</dt>
                    <dd>{doc.projectCode} · {doc.site}</dd>
                    <dt>Work order</dt>
                    <dd>{doc.workOrderNumber || '—'}{doc.serviceName ? ` · ${doc.serviceName}` : ''}</dd>
                    <dt>Tanggal</dt>
                    <dd>{fmtDate(doc.date)}</dd>
                    <dt>Dibuat oleh</dt>
                    <dd>{doc.creator || '—'}</dd>
                    <dt>Catatan</dt>
                    <dd>{doc.note || '—'}</dd>
                  </dl>

                  <div className="row" style={{ justifyContent: 'space-between', margin: '16px 0 8px' }}>
                    <b style={{ fontSize: 13 }}>Lampiran ({doc.files.length})</b>
                    {canEdit ? (
                      <>
                        <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(event) => upload(event.target.files?.[0])} />
                        <button className="btn sm" onClick={() => fileRef.current?.click()}>
                          <Upload size={14} /> Unggah
                        </button>
                      </>
                    ) : null}
                  </div>
                  {doc.files.length ? (
                    <div style={{ display: 'grid', gap: 6 }}>
                      {doc.files.map((file) => (
                        <div key={file.id} className="srow" style={{ border: '1px solid var(--bd)', borderRadius: 8, padding: '6px 8px' }}>
                          <FileText size={15} className="mu" />
                          <button className="lnk" style={{ minWidth: 0, textAlign: 'left' }} onClick={() => openFile(file)} title="Lihat lampiran">
                            <b style={{ display: 'block', fontSize: 12.5 }}>{file.name}</b>
                            <span className="mu" style={{ fontSize: 11 }}>
                              {kb(file.size)} · {fmtDateTime(file.at)}
                            </span>
                          </button>
                          <span className="sp" />
                          <button className="ib" onClick={() => downloadFile(file)} title="Unduh" aria-label={`Unduh ${file.name}`}>
                            <Download size={14} />
                          </button>
                          {canEdit ? (
                            <button className="ib dn" onClick={() => removeFile(file)} title="Hapus lampiran" aria-label={`Hapus ${file.name}`}>
                              <Trash2 size={14} />
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mu" style={{ fontSize: 12 }}>Belum ada lampiran.</div>
                  )}

                  {preview && viewUrl ? (
                    <div style={{ marginTop: 12 }}>
                      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                        <b style={{ fontSize: 12 }}>{preview.name}</b>
                        <button className="btn sm" onClick={() => setPreview(null)}>Tutup</button>
                      </div>
                      {preview.mime.startsWith('image/') ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={viewUrl} alt={preview.name} style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--bd)' }} />
                      ) : (
                        <a className="btn sm" href={viewUrl} target="_blank" rel="noreferrer">Buka file di tab baru</a>
                      )}
                    </div>
                  ) : null}

                  <div style={{ marginTop: 16 }}>
                    <label className="mu" style={{ fontSize: 11.5, display: 'block', marginBottom: 6 }}>Generate dokumen terkait</label>
                    <select className="inp" value="" onChange={(event) => event.target.value && setGenType(event.target.value)} aria-label="Generate dokumen">
                      <option value="">Pilih tipe dokumen…</option>
                      {usedTypes.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : null}
            </aside>
          </div>

          <div className="mf">
            {doc ? (
              <>
                <a className="btn" href={`/api/documents/${id}/pdf`}>
                  <Download size={16} /> Unduh PDF
                </a>
                {canEdit ? (
                  <button className="btn" onClick={() => setEditOpen(true)}>
                    Edit
                  </button>
                ) : null}
                <span className="sp" />
                {canDelete ? (
                  <button className="btn dn" onClick={removeDoc}>
                    <Trash2 size={16} /> Hapus
                  </button>
                ) : null}
              </>
            ) : null}
            <button className="btn pri" onClick={onClose}>
              Tutup
            </button>
          </div>
        </div>
      </div>

      <div className="ov-stack">
        {editOpen && doc ? (
          <div className="ov show">
            <div className="panel w" role="dialog" aria-modal="true">
              <FormModal
                title={`Edit ${doc.number}`}
                fields={[
                  { name: 'status', label: 'Status', type: 'select', value: doc.status, options: STATUS_OPTIONS.map((s) => ({ value: s, label: titleCase(s) })) },
                  { name: 'version', label: 'Versi', type: 'number', value: doc.version },
                  { name: 'note', label: 'Catatan', type: 'textarea', full: true, value: doc.note || '' },
                  { name: 'text', label: 'Isi dokumen', type: 'textarea', full: true, value: doc.text || '', hint: 'Teks ini dipakai untuk dokumen QUO/PO/RPT dan sebagai cadangan bila PDF belum dibuat.' },
                ]}
                submitLabel="Simpan perubahan"
                onSubmit={async (values) => {
                  await api.patch(`/api/documents/${doc.id}`, {
                    status: values.status,
                    version: Number(values.version) || doc.version,
                    note: values.note || '',
                    text: values.text || '',
                  })
                  toast('Dokumen diperbarui', 'ok', doc.number)
                  setEditOpen(false)
                  load()
                  setReload((n) => n + 1)
                  onChange?.()
                }}
                onClose={() => setEditOpen(false)}
              />
            </div>
          </div>
        ) : null}

        {genType && doc ? (
          <div className="ov show">
            <div className="panel" role="dialog" aria-modal="true">
              <FormModal
                title={`Generate ${genType} — project ${doc.projectCode}`}
                intro={`Dokumen baru dibuat sebagai PDF untuk project yang sama (${doc.customerName}).`}
                fields={[
                  ...(genType === 'FAB' || genType === 'BAST'
                    ? [{ name: 'workOrderId', label: 'Work order', type: 'select' as const, full: true, options: [{ value: '', label: '— Tanpa work order —' }, ...(doc.workOrderId ? [{ value: doc.workOrderId, label: doc.workOrderNumber || doc.workOrderId }] : [])] }]
                    : []),
                  { name: 'note', label: 'Catatan', type: 'textarea' as const, full: true, required: false },
                ]}
                submitLabel={`Generate ${genType}`}
                onSubmit={async (values) => {
                  const result = await api.post<{ number: string }>('/api/documents/create', {
                    type: genType,
                    projectId: doc.projectId,
                    workOrderId: values.workOrderId || null,
                    note: values.note || undefined,
                  })
                  toast('Dokumen dibuat', 'ok', result.number)
                  setGenType(null)
                  onChange?.()
                }}
                onClose={() => setGenType(null)}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
