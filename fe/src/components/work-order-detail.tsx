'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { FormModal } from '@/components/form'

type WoTask = {
  id: string
  number: string | null
  title: string
  description: string | null
  teamId: string
  teamName: string
  status: string
  statusLabel: string
  priority: string
  assignee: { id: string; name: string } | null
  contactDate: string | null
  dueDate: string | null
  evidence: string | null
}

export type WoDetail = {
  id: string
  number: string
  title: string
  date: string | null
  dueDate: string | null
  overdue: boolean
  category: string
  categoryLabel: string
  status: { id: string; name: string; color: string }
  serviceName: string
  serviceType: string | null
  capacity: string | null
  installationAddress: string | null
  picName: string | null
  phone: string | null
  activeDate: string | null
  notes: string | null
  creator: { id: string; name: string } | null
  project: { id: string; code: string; name: string; site: string; status: string; progress: number; description: string | null }
  customer: { id: string; customerId: string; name: string; alias: string | null }
  service: { sid: string; cid: string; serviceId: string; serviceLabel: string; serviceName: string; capacity: string | null; status: string; vlan: string | null; router: string | null; bgpNeighbor: string | null; asn: string | null } | null
  tasks: WoTask[]
  documents: { id: string; number: string; type: string; status: string; date: string | null; version: number }[]
  surveys: { id: string; number: string; status: string; date: string | null; surveyor: string | null }[]
  assets: { id: string; asset: { id: string; code: string; name: string } | null; user: { id: string; name: string } | null; note: string | null; date: string | null }[]
  comments: { id: string; body: string; author: { id: string; name: string }; createdAt: string }[]
  approvals: { id: string; title: string; status: string; date: string | null; steps: { name: string; status: string }[] }[]
  transitions: { id: string; label: string }[]
}


/**
 * Form task baru untuk sebuah work order. Divisi wajib dipilih (TEK/KOM/INF/OPS).
 */
export function NewTaskModal({ wo, onClose, onCreated }: { wo: WoDetail; onClose: () => void; onCreated?: () => void }) {
  const { toast } = useUI()
  const [teams, setTeams] = useState<{ id: string; name: string }[]>([])
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  useEffect(() => {
    api.get<{ teams: { id: string; name: string }[]; users: { id: string; name: string }[] }>('/api/options').then((d) => {
      setTeams(d.teams.filter((t) => t.id !== 'GEN'))
      setUsers(d.users)
    })
  }, [])
  return (
    <div className="ov show">
      <div className="panel" role="dialog" aria-modal="true">
        <FormModal
          title={`Task Baru — ${wo.number}`}
          fields={[
            { name: 'title', label: 'Judul task', required: true, full: true },
            { name: 'teamId', label: 'Divisi', type: 'select', required: true, options: teams.map((t) => ({ value: t.id, label: `${t.id} — ${t.name}` })) },
            { name: 'assigneeId', label: 'PIC', type: 'select', options: [{ value: '', label: '— Belum ditugaskan —' }, ...users.map((u) => ({ value: u.id, label: u.name }))] },
            { name: 'priority', label: 'Prioritas', type: 'select', value: 'Medium', options: ['Critical', 'High', 'Medium', 'Low'].map((p) => ({ value: p, label: p })) },
            { name: 'dueDate', label: 'Tenggat', type: 'date', value: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) },
            { name: 'description', label: 'Deskripsi', type: 'textarea', full: true },
          ]}
          submitLabel="Simpan task"
          onSubmit={async (values) => {
            await api.post('/api/tasks/create', {
              workOrderId: wo.id,
              teamId: values.teamId,
              title: values.title,
              description: values.description || '',
              assigneeId: values.assigneeId || null,
              priority: values.priority,
              dueDate: values.dueDate || null,
            })
            toast('Task dibuat', 'ok', `${values.teamId}: ${values.title}`)
            if (onCreated) onCreated()
            else window.location.reload()
          }}
          onClose={onClose}
        />
      </div>
    </div>
  )
}

export function useWoDetail(id: string, reloadKey = 0) {
  const [state, setState] = useState<{ wo: WoDetail | null; error: string | null }>({ wo: null, error: null })
  useEffect(() => {
    if (!id) return
    setState({ wo: null, error: null })
    api
      .get<WoDetail>(`/api/work-orders/${id}`)
      .then((wo) => setState({ wo, error: null }))
      .catch((e: Error) => setState({ wo: null, error: e.message }))
  }, [id, reloadKey])
  return state
}

export function WoDetailSkeleton() {
  return (
    <>
      <div className="ph">
        <div>
          <div className="sk" style={{ height: 28, maxWidth: 380 }} />
          <div style={{ height: 8 }} />
          <div className="sk" style={{ height: 14, maxWidth: 460 }} />
        </div>
      </div>
      <div className="sk" style={{ height: 36, width: '100%', marginBottom: 16 }} />
      <div className="grid g12">
        <div className="s8">
          <div className="sk" style={{ height: 320 }} />
        </div>
        <div className="s4">
          <div className="sk" style={{ height: 320 }} />
        </div>
      </div>
    </>
  )
}

