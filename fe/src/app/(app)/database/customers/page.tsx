import { Suspense } from 'react'
import { CustomersView } from '@/components/database-customers'
import { PageSkeleton } from '@/components/atoms'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomersView />
    </Suspense>
  )
}
