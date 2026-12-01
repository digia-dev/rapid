import { CustomerDetailView } from '@/components/database-customers'

export default async function Page({ params }: { params: Promise<{ id: string; tab: string }> }) {
  const { id, tab } = await params
  return <CustomerDetailView id={id} tab={tab} />
}
