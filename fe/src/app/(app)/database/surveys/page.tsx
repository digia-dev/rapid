import { ClientRedirect } from '@/components/client-redirect'

/** Survey kini bagian dari Work Order; daftarnya bisa diakses dari menu Work Order. */
export default function Page() {
  return <ClientRedirect to="/project/workorders" />
}
