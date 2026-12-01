import { Suspense } from 'react'
import { InboxPage } from '@/components/inbox-page'
import { PageSkeleton } from '@/components/atoms'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InboxPage />
    </Suspense>
  )
}
