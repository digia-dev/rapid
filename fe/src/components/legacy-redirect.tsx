import { redirect } from 'next/navigation'

/** Penanda rute lama: dipertahankan sebagai redirect agar tautan/ bookmark lama tetap hidup. */

export function LegacyRedirect({ id, tab }: { id: string; tab?: string }) {
  redirect(`/project/detail/${id}/${TAB_ALIASES[tab || ''] || 'overview'}`)
}

const TAB_ALIASES: Record<string, string> = {
  overview: 'overview',
  workorders: 'workorders',
  tasks: 'tasks',
  documents: 'documents',
  approvals: 'approvals',
  activity: 'activity',
  // Tab yang dihapus diarahkan ke halaman yang kini menjadi rumahnya.
  board: 'tasks',
  timeline: 'workorders',
  calendar: 'workorders',
  survey: 'workorders',
  assets: 'documents',
}
