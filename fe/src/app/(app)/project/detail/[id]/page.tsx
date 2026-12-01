import { ClientRedirect } from '@/components/client-redirect'

/** `/project/detail/[id]` → tab Ringkasan. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ClientRedirect to={`/project/detail/${id}/overview`} />
}
