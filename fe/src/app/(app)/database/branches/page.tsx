import { ClientRedirect } from '@/components/client-redirect'

/** Branches = master organisasi → Pengaturan. */
export default function Page() {
  return <ClientRedirect to="/pengaturan/org" />
}
