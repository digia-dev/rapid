import { notFound } from 'next/navigation'
import { InboxView } from '@/components/inbox'
import { isInboxTab } from '@/lib/inbox-tabs'

/** `/beranda/inbox/[tab]` — Approval, Task, atau Dokumen. */
export default async function Page({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params
  if (!isInboxTab(tab) || tab === 'semua') notFound()
  return <InboxView initialTab={tab} />
}
