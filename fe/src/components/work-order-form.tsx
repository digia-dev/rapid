'use client'

import { FormModal, useMeta } from '@/components/form'
import { useUI } from '@/lib/ui'
import { api } from '@/lib/api'
import type { Meta } from '@/lib/types'
import { addDays, DEFAULT_WO_DAYS, today, titleCase } from '@/lib/format'

export function NewWorkOrderModal({ meta, onClose }: { meta: Meta; onClose: () => void }) {
  const { toast } = useUI()
  return (
    <FormModal
      title="Work Order Baru"
      wide
      submitLabel="Simpan draft"
      intro={
        <div className="note" style={{ marginBottom: 12 }}>
          Work order baru disimpan sebagai <b>DRAFT</b>. Project otomatis dibuat berdasarkan pelanggan (CID) + site. Nomor WO disusun otomatis (WO/3174/YYYY/BULAN/SEQ).
        </div>
      }
      fields={[
        { name: 'customerId', label: 'Pelanggan', type: 'select', required: true, full: true, value: meta.customers[0]?.id, options: (meta.customers || []).map((c) => ({ value: c.id, label: `${c.customerId} — ${c.name}` })) },
        { name: 'site', label: 'Site / Lokasi', required: true, value: meta.sidOptions?.[0]?.site || 'Jakarta' },
        { name: 'sid', label: 'SID / layanan existing', type: 'select', value: '', options: [{ value: '', label: '— Layanan baru (tanpa SID) —' }, ...(meta.sidOptions || []).slice(0, 300).map((s) => ({ value: s.sid, label: `${s.sid} · ${s.serviceName} · ${s.status}` }))], hint: 'Boleh dikosongkan untuk layanan baru.' },
        { name: 'category', label: 'Kategori', type: 'select', required: true, value: 'PEMASANGAN BARU', options: (meta.categories || []).map((c) => ({ value: c, label: titleCase(c) })) },
        { name: 'serviceName', label: 'Nama layanan', required: true, value: '' },
        { name: 'capacity', label: 'Kapasitas', value: '' },
        { name: 'serviceType', label: 'Jenis layanan', type: 'select', value: '', options: [{ value: '', label: '— Pilih —' }, ...(meta.services || []).map((s) => ({ value: s.id, label: `${s.id} — ${s.name}` }))] },
        { name: 'contactDate', label: 'Tanggal order', type: 'date', required: true, value: today() },
        { name: 'dueDate', label: 'Tenggat WO', type: 'date', required: true, value: addDays(today(), DEFAULT_WO_DAYS), hint: 'Dasar penanda "terlambat": WO yang belum DONE setelah tanggal ini dihitung terlambat.' },
        { name: 'picName', label: 'PIC pelanggan', value: '' },
        { name: 'phone', label: 'No. HP PIC', value: '' },
        { name: 'installationAddress', label: 'Alamat instalasi', value: '', full: true },
        { name: 'notes', label: 'Catatan', type: 'textarea', value: '', full: true },
        { name: 'teamIds', label: 'Task awal per divisi', type: 'checks', full: true, values: ['TEK'], options: (meta.teams || []).filter((t) => t.id !== 'GEN').map((t) => ({ value: t.id, label: `${t.id} — ${t.name}` })) },
      ]}
      onSubmit={async (values) => {
        const payload = {
          customerId: values.customerId,
          site: values.site,
          sid: values.sid || null,
          category: values.category,
          serviceName: values.serviceName,
          serviceType: values.serviceType || null,
          capacity: values.capacity || null,
          installationAddress: values.installationAddress || null,
          picName: values.picName || null,
          phone: values.phone || null,
          contactDate: values.contactDate,
          dueDate: values.dueDate || null,
          notes: values.notes || null,
          teamIds: (values.teamIds as string[]) || [],
          statusId: 'draft',
        }
        const result = await api.post<{ id: string; number: string }>('/api/work-orders/create', payload)
        toast('Work order dibuat', 'ok', result.number)
        window.location.href = '/project/workorders'
      }}
      onClose={onClose}
    />
  )
}

export { useMeta }
