import { notFound } from 'next/navigation'
import { ReportView } from '@/components/report'
import { REPORT_LABELS } from '@/lib/report-format'

export default async function Page({ params }: { params: Promise<{ report: string }> }) {
  const { report } = await params
  if (!REPORT_LABELS[report]) notFound()
  return <ReportView report={report} />
}
