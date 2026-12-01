import { ClientRedirect } from '@/components/client-redirect'

/** `/settings/*` → `/pengaturan/*`. */
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  const target = ['integrasi', 'users', 'workflow', 'org'].includes(section) ? section : 'integrasi'
  return <ClientRedirect to={`/pengaturan/${target}`} />
}
