'use client'

import { useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { FormModal } from '@/components/form'

const TYPES = ['QUO', 'MSA', 'FAB', 'BAST'] as const
const MAX_BYTES = 8 * 1024 * 1024
const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx'

export type WorkOrderOption = { id: string; number: string; category: string; serviceName: string }

/**
 * Unggah berkas dokumen ke work order dengan tipe tertentu.
 * Berkas masuk ke dokumen tipe tersebut; bila work order belum punya, dokumen dibuat otomatis.
 */
export function DocumentUploadModal({
  workOrders,
  defaultType = 'BAST',
  onClose,
  onUploaded,
}: {
  workOrders: WorkOrderOption[]
  defaultType?: string
  onClose: () => void
  onUploaded: (result: { number: string; type: string; created: boolean }) => void
}) {
  const { toast } = useUI()
  const [file, setFile] = useState<File | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const options = useMemo(
    () => workOrders.map((wo) => ({ value: wo.id, label: `${wo.number} · ${wo.serviceName || wo.category}` })),
    [workOrders],
  )

  return (
    <div className="ov show" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="panel" role="dialog" aria-modal="true" aria-label="Unggah dokumen">
        <FormModal
          title="Unggah Dokumen"
          intro="Pilih work order dan tipe dokumen, lalu lampirkan berkasnya (PDF/gambar/Word/Excel, maks. 8 MB)."
          fields={[
            { name: 'type', label: 'Tipe dokumen', type: 'select', required: true, value: defaultType, options: TYPES.map((t) => ({ value: t, label: t })) },
            { name: 'workOrderId', label: 'Work order', type: 'select', required: true, full: true, options: options },
            { name: 'note', label: 'Catatan', type: 'textarea', full: true, required: false },
          ]}
          submitLabel="Unggah"
          extra={
            <div className="fld" style={{ marginTop: 12 }}>
              <label htmlFor="doc-file">
                Berkas <span className="req">*</span>
              </label>
              <input
                id="doc-file"
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                onChange={(event) => {
                  const picked = event.target.files?.[0] || null
                  if (picked && picked.size > MAX_BYTES) {
                    toast('File terlalu besar', 'err', 'Maksimal 8 MB')
                    event.target.value = ''
                    return
                  }
                  setFile(picked)
                }}
              />
              <div className="hint">
                {file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB` : 'PDF, JPG/PNG, TXT/CSV, DOCX, atau XLSX.'}
              </div>
            </div>
          }
          onSubmit={async (values) => {
            if (!file) {
              toast('Berkas wajib dipilih', 'err')
              throw new Error('Berkas wajib dipilih')
            }
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader()
              reader.onload = () => resolve(String(reader.result))
              reader.onerror = () => reject(new Error('Gagal membaca berkas'))
              reader.readAsDataURL(file)
            })
            const result = await api.post<{ number: string; type: string; created: boolean }>('/api/documents/upload', {
              workOrderId: values.workOrderId,
              type: values.type,
              note: values.note || undefined,
              name: file.name,
              dataUrl,
            })
            toast(result.created ? 'Dokumen dibuat & berkas diunggah' : 'Berkas diunggah', 'ok', `${result.type} ${result.number}`)
            onUploaded(result)
          }}
          onClose={onClose}
        />
      </div>
    </div>
  )
}
