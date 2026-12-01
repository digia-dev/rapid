'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { Badge, Card, Empty, PageHeader, PageSkeleton, ProgressBar } from '@/components/atoms'
import type { ProjectRow } from '@/lib/types'
import { fmtDate } from '@/lib/format'

/**
 * Papan Stage — monitoring stage project dalam satu layar.
 * Menggantikan menu Task → Board Divisi dan tab Board/Calendar di detail project.
 */

/** Urutan stage sama dengan alur project di backend. */
export const STAGES = [
  'Request Received',
  'Data Verification',
  'Survey',
  'Survey Review',
  'Feasibility Review',
  'Document Preparation',
  'Approval',
  'Work Order',
  'Scheduling',
  'Execution',
  'Verification',
  'BAST',
  'Completed',
] as const

type ProjectResponse = {
  rows: ProjectRow[]
  total: number
  summary: { total: number; aktif: number; selesai: number; draft: number; overdue: number; customerCount: number }
}

export function ProjectBoardView() {
  const router = useRouter()
  const [data, setData] = useState<ProjectResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [stage, setStage] = useState<string>(STAGES[0])

  const load = () => {
    setReady(false)
    api
      .get<ProjectResponse>(`/api/projects${qs({ size: 200 })}`)
      .then((response) => {
        setData(response)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setReady(true))
  }

  useEffect(load, [])

  const columns = useMemo(() => {
    const rows = data?.rows || []
    return STAGES.map((stage) => ({ stage, projects: rows.filter((project) => project.stage === stage) }))
  }, [data])

  // Project dengan stage di luar daftar tetap terlihat supaya tidak "hilang" dari papan.
  const unknownStage = useMemo(() => (data?.rows || []).filter((project) => !STAGES.includes(project.stage as (typeof STAGES)[number])), [data])

  if (!ready && !data) return <PageSkeleton />

  return (
    <>
      <PageHeader
        title="Papan Stage"
        subtitle="Monitoring stage project dari Request Received sampai Completed. Klik kartu untuk membuka detail project."
        actions={
          <button className="btn hide-mobile" onClick={load}>
            <RefreshCw size={16} /> Muat ulang
          </button>
        }
      />
      {error ? (
        <Card>
          <Empty title="Gagal memuat project" desc={error} />
        </Card>
      ) : null}
      {!data?.rows.length && !error ? <Card><Empty title="Belum ada project" desc="Buat project baru dari menu Project." /></Card> : null}
      {data?.rows.length ? (
        <>
          {/* Mobile: satu stage penuh per layar, pilih lewat chip (menggantikan geser horizontal). */}
          <div className="stage-chips" role="tablist" aria-label="Pilih stage">
            {columns.map((column) => (
              <button
                key={column.stage}
                role="tab"
                aria-selected={stage === column.stage}
                className={stage === column.stage ? 'on' : ''}
                onClick={() => setStage(column.stage)}
              >
                {column.stage}
                <span>{column.projects.length}</span>
              </button>
            ))}
          </div>
          <div className="kb">
            {columns.map((column) => (
              <section className={`kc ${stage === column.stage ? '' : 'mhide'}`} key={column.stage} aria-label={column.stage}>
              <h4>
                <span>{column.stage}</span>
                <span>{column.projects.length}</span>
              </h4>
              {column.projects.map((project) => (
                <div
                  key={project.id}
                  className="kcard"
                  role="button"
                  tabIndex={0}
                  onClick={() => router.push(`/project/detail/${project.id}/overview`)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') router.push(`/project/detail/${project.id}/overview`)
                  }}
                  aria-label={`${project.code} ${project.name}`}
                >
                  <span className="ti">{project.name}</span>
                  <div className="mu clamp-sm" style={{ fontSize: 12 }}>
                    {project.customer.name}
                  </div>
                  <div className="mu" style={{ fontSize: 11 }}>
                    {project.code}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <ProgressBar value={project.progress} />
                  </div>
                  <div className="ft">
                    <span>{project.workOrderCount} WO</span>
                    <span className="sp" />
                    <span className={project.overdue ? 'dn' : ''}>{project.dueDate ? fmtDate(project.dueDate) : '—'}</span>
                  </div>
                </div>
              ))}
              {!column.projects.length ? (
                <div className="mu" style={{ padding: 10, textAlign: 'center', fontSize: 12 }}>
                  Tidak ada project
                </div>
              ) : null}
            </section>
          ))}
          </div>
        </>
      ) : null}
      {unknownStage.length ? (
        <Card title="Stage lain" className="mb">
          {unknownStage.map((project) => (
            <div className="srow" key={project.id}>
              <button className="lnk" onClick={() => router.push(`/project/detail/${project.id}/overview`)}>
                {project.code} — {project.name}
              </button>
              <Badge label={project.stage || '—'} color="gray" />
            </div>
          ))}
        </Card>
      ) : null}
    </>
  )
}
