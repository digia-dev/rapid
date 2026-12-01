import { CustomerDetailView } from '@/components/database-customers'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <CustomerDetailView id={id} tab="overview" />
}
