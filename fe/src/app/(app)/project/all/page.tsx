import { Suspense } from 'react'
import { ProjectsView } from '@/components/project-list'
import { PageSkeleton } from '@/components/atoms'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectsView scope="all" />
    </Suspense>
  )
}
