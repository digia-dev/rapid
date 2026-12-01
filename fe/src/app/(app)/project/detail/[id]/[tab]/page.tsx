import { Suspense } from 'react'
import { ProjectPageView } from '@/components/project-page'

function ProjectSkeleton() {
  return (
    <>
      <div className="sk" style={{ height: 28, maxWidth: 360 }} />
      <div className="sk" style={{ height: 14, maxWidth: 480 }} />
      <div className="sk" style={{ height: 38, marginBottom: 16 }} />
      <div className="sk" style={{ height: 240 }} />
    </>
  )
}

/** Detail project — `/project/detail/[id]/[tab]`. */
export default async function Page({ params }: { params: Promise<{ id: string; tab: string }> }) {
  const { id, tab } = await params
  return (
    <Suspense fallback={<ProjectSkeleton />}>
      <ProjectPageView id={id} tab={tab} />
    </Suspense>
  )
}
