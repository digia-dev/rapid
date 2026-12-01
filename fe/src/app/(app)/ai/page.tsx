import { ClientRedirect } from '@/components/client-redirect'

/** `/ai` dihapus dari sidebar; chat tetap tersedia lewat tombol melayang. */
export default function Page() {
  return <ClientRedirect to="/beranda/ringkasan" />
}
