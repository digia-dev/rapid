'use client'

import Link from 'next/link'
import { ArrowRight, BarChart3 } from 'lucide-react'
import { Card, PageHeader } from '@/components/atoms'
import { REPORT_CATALOG, REPORT_LABELS } from '@/lib/report-format'

/** Indeks semua laporan — satu pintu masuk, menggantikan dua halaman laporan lama. */
export function ReportsIndexView() {
  return (
    <>
      <PageHeader
        title="Laporan"
        subtitle="Semua laporan yang dapat digenerate dari data MDP. Pilih laporan untuk melihat detail dan mengekspor CSV."
      />
      <div className="grid g3">
        {REPORT_CATALOG.map((report) => (
          <Card
            key={report.key}
            className="hint-only"
            title={
              <span className="row" style={{ gap: 8 }}>
                <BarChart3 size={16} style={{ color: 'var(--blue)' }} />
                {REPORT_LABELS[report.key]}
              </span>
            }
            action={
              <Link href={`/laporan/${report.key}`} className="btn sm" aria-label={`Buka ${REPORT_LABELS[report.key]}`}>
                Buka <ArrowRight size={12} />
              </Link>
            }
          >
            <p className="mu hide-sm" style={{ margin: 0 }}>
              {report.hint}
            </p>
          </Card>
        ))}
      </div>
    </>
  )
}
