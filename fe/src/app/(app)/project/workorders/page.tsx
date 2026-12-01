import { Suspense } from 'react'
import { WorkOrdersView } from '@/components/work-orders'
import { PageSkeleton } from '@/components/atoms'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WorkOrdersView />
    </Suspense>
  )
}
