'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { WorkOrderPopup } from '@/components/work-order-popup'
import { Badge, Card, Empty, PageHeader, PageSkeleton, StatusBadge, Tabs } from '@/components/atoms'
import { FormModal, useMeta } from '@/components/form'
import { fmtDate } from '@/lib/format'

type SurveyRow = {
  id: string
  number: string
  date: string | null
  status: string
  projectId: string
  projectCode: string
  site: string
  customerName: string
  workOrderId: string | null
  workOrderNumber: string | null
  surveyor: { id: string; name: string } | null
  observations: string | null
  distance: string | null
  core: string | null
  rx: string | null
  los: string | null
  recommendation: string | null
  constraint: string | null
  note: string | null
}

export function SurveysView() {
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const [data, setData] = useState<{ rows: SurveyRow[]; summary: Record<string, number> } | null>(null)
  const [newOpen, setNewOpen] = useState(searchParams.get('new') === '1')
  const [status, setStatus] = useState('')
  const [tick, setTick] = useState(0)
  const [woOpen, setWo] = useState<string | null>(null)
  const meta = useMeta()
  const { toast } = useUI()

  useEffect(() => {
    api
      .get<{ rows: SurveyRow[]; summary: Record<string, number> }>(`/api/surveys${qs({ status })}`)
      .then(setData)
      .catch(() => setData(null))
  }, [status, tick])

  const canReview = ['Manager', 'Director', 'Admin'].includes(user?.role || '')

  const act = async (row: SurveyRow, action: 'approve' | 'submit') => {
    try {
      await api.patch(`/api/surveys/${row.id}`, { action })
      toast(action === 'approve' ? 'Survey disetujui' : 'Survey diajukan', 'ok', row.number)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memproses survey', 'err')
    }
    setTick((n) => n + 1)
  }

  if (!data) return <PageSkeleton />

  return (
    <>
      <PageHeader
        title="Survey"
        subtitle="Survey site untuk layanan baru/upgrade: observasi teknis, jarak ke POP, core fiber, dan rekomendasi."
        actions={
          meta ? (
            <button className="btn pri" onClick={() => setNewOpen(true)}>
              <Plus size={16} /> Survey Baru
            </button>
          ) : null
        }
      />
      <div className="grid g4 mb">
        {[
          { label: 'Total Survey', value: data.summary.total },
          { label: 'Approved', value: data.summary.approved },
          { label: 'Diajukan', value: data.summary.submitted },
          { label: 'Draft / Revisi', value: (data.summary.draft || 0) + (data.summary.rejected || 0) },
        ].map((c) => (
          <div className="kpi" key={c.label}>
            <div className="top">
              <span>{c.label}</span>
            </div>
            <div className="n">{c.value}</div>
          </div>
        ))}
      </div>
      <div className="tb">
        <select className="inp" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Status: Semua</option>
          {['draft', 'submitted', 'approved', 'rejected'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span className="sp" />
        <Link className="btn" href="/project/workorders">
          Work Order terkait →
        </Link>
      </div>
      <div className="tw">
        <table className="t">
          <thead>
            <tr>
              <th>Nomor Survey</th>
              <th>Pelanggan</th>
              <th>Site</th>
              <th>Work Order</th>
              <th>Surveyor</th>
              <th>Tanggal</th>
              <th>Status</th>
              <th style={{ width: 150 }}></th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((s) => (
              <tr key={s.id}>
                <td>
                  <b>{s.number}</b>
                  {s.observations ? <div className="mu">{s.observations.slice(0, 70)}</div> : null}
                </td>
                <td>{s.customerName}</td>
                <td>{s.site}</td>
                <td>{s.workOrderId ? <button type="button" className="lnk" onClick={() => s.workOrderId && setWo(s.workOrderId)}>{s.workOrderNumber}</button> : '—'}</td>
                <td>{s.surveyor?.name || '—'}</td>
                <td className="nw">{fmtDate(s.date)}</td>
                <td>
                  <StatusBadge status={s.status} />
                </td>
                <td>
                  {s.status === 'submitted' && canReview ? (
                    <>
                      <button className="btn sm" onClick={() => act(s, 'submit')}>
                        Detail
                      </button>
                      <button className="btn sm pri" onClick={() => act(s, 'approve')}>
                        Setujui
                      </button>
                    {woOpen ? <WorkOrderPopup id={woOpen} onClose={() => setWo(null)} /> : null}
      </>
                  ) : s.status === 'draft' ? (
                    <button className="btn sm" onClick={() => act(s, 'submit')}>
                      Ajukan
                    </button>
                  ) : (
                    <span className="mu" style={{ fontSize: 12 }}>
                      {s.los ? `LOS: ${s.los}` : ''}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.rows.length ? <Empty title="Belum ada survey" desc="Survey dibuat dari work order pemasangan baru." /> : null}
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        {data.rows.slice(0, 2).map((s) => (
          <Card key={s.id} title={`Hasil Survey ${s.number}`}>
            <dl className="dl">
              <dt>Observasi</dt>
              <dd>{s.observations || '—'}</dd>
              <dt>Jarak ke POP</dt>
              <dd>{s.distance ? `${s.distance} m` : '—'}</dd>
              <dt>Core tersedia</dt>
              <dd>{s.core || '—'}</dd>
              <dt>Rx power</dt>
              <dd>{s.rx ? `${s.rx} dBm` : '—'}</dd>
              <dt>Line of sight</dt>
              <dd>{s.los || '—'}</dd>
              <dt>Rekomendasi</dt>
              <dd>{s.recommendation || '—'}</dd>
              <dt>Kendala</dt>
              <dd>{s.constraint || '—'}</dd>
            </dl>
          </Card>
        ))}
      </div>
      {newOpen && meta ? (
        <div className="ov show">
          <div className="panel" role="dialog" aria-modal="true">
            <FormModal
              title="Survey Baru"
              fields={[
                { name: 'projectId', label: 'Project', type: 'select', required: true, full: true, options: [] },
                { name: 'date', label: 'Tanggal survey', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
                { name: 'surveyorId', label: 'Surveyor', type: 'select', options: meta.users.map((u) => ({ value: u.id, label: u.name })) },
                { name: 'observations', label: 'Observasi teknis', type: 'textarea', full: true },
                { name: 'distance', label: 'Jarak ke POP (m)' },
                { name: 'core', label: 'Core fiber tersedia' },
                { name: 'rx', label: 'Rx power (dBm)' },
                { name: 'los', label: 'Line of sight', type: 'select', options: ['Clear', 'Obstructed', 'Not applicable'].map((x) => ({ value: x, label: x })) },
                { name: 'recommendation', label: 'Rekomendasi', type: 'textarea', full: true },
                { name: 'constraint', label: 'Kendala', type: 'textarea', full: true },
              ]}
              submitLabel="Simpan survey"
              onSubmit={async (values) => {
                await api.post('/api/surveys/create', { ...values, status: 'submitted' })
                setNewOpen(false)
                setTick((n) => n + 1)
              }}
              onClose={() => setNewOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </>
  )
}

void ChevronLeft
void ChevronRight
void Tabs
void Badge
