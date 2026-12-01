import { ClientRedirect } from '@/components/client-redirect'

/** `/database/workorders` → Work Order kini berada di menu Project. */
export default function Page() {
  return <ClientRedirect to="/project/workorders" />
}
