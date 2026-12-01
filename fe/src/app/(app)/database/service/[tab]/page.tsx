import { redirect } from 'next/navigation'
import { ServiceView } from '@/components/database-service'

const TABS = ['catalog', 'instances', 'products']

/**
 * `/database/service/[tab]` — katalog layanan, layanan pelanggan (SID), dan produk.
 * Segmen disimpan sebagai satu nilai utuh (dulu terbaca per huruf, sehingga semua tab tampil kosong).
 */
export default async function Page({ params }: { params: Promise<{ tab: string | string[] }> }) {
  const value = (await params).tab
  const tab = Array.isArray(value) ? value.join('/') : value
  if (!TABS.includes(tab)) redirect('/database/service/catalog')
  return <ServiceView tab={tab} />
}
