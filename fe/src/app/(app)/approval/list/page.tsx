import { PendingApprovalsView } from '@/components/approval-view'

/** `/approval/list` — seluruh approval yang menunggu keputusan. */
export default async function Page({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams
  return <PendingApprovalsView openId={open} />
}
