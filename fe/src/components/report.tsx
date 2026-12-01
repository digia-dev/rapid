'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Printer } from 'lucide-react'
import { api, qs } from '@/lib/api'
import { Card, Empty, PageHeader, PageSkeleton } from '@/components/atoms'
import { Chart } from '@/components/chart'
import { formatValue, REPORT_LABELS } from '@/lib/report-format'

/**
 * Satu router laporan untuk semua jenis laporan.
 * Daftar jenis ada di {@link REPORT_LABELS}; menambah laporan cukup menambah entri.
 */

type ReportData = {
  kpi: { label: string; value: string | number; hint: string }[]
  table: { headers: string[]; rows: (string | number)[][] }
  extra?: { title: string; rows: [string, string | number][] }[]
}

export function ReportView({ report }: { report: string }) {
  const [data, setData] = useState<ReportData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const label = REPORT_LABELS[report] || 'Laporan'

  useEffect(() => {
    setData(null)
    setError(null)
    api
      .get<ReportData>(`/api/reports${qs({ type: report })}`)
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [report])

  return (
    <>
      <PageHeader
        title={`Laporan ${label}`}
        subtitle="Analitik yang dihitung langsung dari data MDP. Gunakan ekspor CSV atau print untuk arsip."
        actions={
          <>
            <button className="btn" onClick={() => window.print()}>
              <Printer size={16} /> Print
            </button>
            <button className="btn pri" onClick={() => data && exportCsv(`${report}-report`, data.table)}>
              Ekspor CSV
            </button>
          </>
        }
      />
      {error ? (
        <Card>
          <Empty title="Gagal memuat laporan" desc={error} />
        </Card>
      ) : null}
      {!data && !error ? <PageSkeleton /> : null}
      {data ? <ReportBody data={data} /> : null}
      <div className="row wrap" style={{ marginTop: 16 }}>
        <Link className="btn" href="/laporan">
          ← Semua laporan
        </Link>
      </div>
    </>
  )
}

function ReportBody({ data }: { data: ReportData }) {
  const chart = chartFor(data)
  return (
    <>
      {chart ? (
        <div className="mb">
          <Card title={chart.title}>
            <Chart type={chart.type} series={chart.series} labels={chart.labels} categories={chart.categories} height={280} />
          </Card>
        </div>
      ) : null}
      <div className="grid g4 mb">
        {data.kpi.map((k) => (
          <div className="kpi" key={k.label}>
            <div className="top">
              <span>{k.label}</span>
            </div>
            <div className="n">{formatValue(k.value)}</div>
            <div className="tr">{k.hint}</div>
          </div>
        ))}
      </div>
      {data.extra?.map((section) => (
        <div className="mb" key={section.title}>
          <Card title={section.title} np>
            <table className="t">
              <tbody>
                {section.rows.map((row) => (
                  <tr key={row[0]}>
                    <th style={{ width: 260 }}>{row[0]}</th>
                    <td>{formatValue(row[1])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ))}
      <Card title="Data" np>
        <table className="t">
          <thead>
            <tr>
              {data.table.headers.map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.table.rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{formatValue(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!data.table.rows.length ? <Empty title="Tidak ada data" desc="Belum ada data untuk laporan ini." /> : null}
      </Card>
      <div className="mu" style={{ fontSize: 11.5, marginTop: 10 }}>
        {data.table.rows.length} baris · sumber: database MDP
      </div>
    </>
  )
}

/**
 * Bentuk chart per jenis laporan, diturunkan dari KPI yang sudah dihitung backend.
 * Hanya laporan dengan angka pembanding yang diberi chart.
 */
type ChartSpec = {
  title: string
  type: 'bar' | 'line' | 'area' | 'donut' | 'pie'
  series: { name: string; data: number[] }[] | number[]
  labels?: string[]
  categories?: string[]
}

function numericKpis(data: ReportData): { label: string; value: number }[] {
  const skipped = /total|jumlah|rata|persen|%/i
  return data.kpi
    .filter((kpi) => typeof kpi.value === 'number' && !skipped.test(kpi.label))
    .map((kpi) => ({ label: kpi.label, value: Number(kpi.value) }))
}

function chartFor(data: ReportData): ChartSpec | null {
  const rows = numericKpis(data)
  if (rows.length < 2) return null
  return {
    title: `Perbandingan ${rows.map((row) => row.label).join(' · ')}`,
    type: 'bar',
    series: [{ name: 'Jumlah', data: rows.map((row) => row.value) }],
    categories: rows.map((row) => row.label),
  }
}

export function exportCsv(name: string, table: { headers: string[]; rows: (string | number)[][] }) {
  const quote = (value: string | number) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const text = [table.headers.map(quote).join(','), ...table.rows.map((row) => row.map(quote).join(','))].join('\n')
  const blob = new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${name}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
