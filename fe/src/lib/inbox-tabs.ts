/**
 * Daftar tab Inbox.
 * Sengaja di modul tanpa 'use client' agar aman dipakai server component
 * (mis. `/beranda/inbox/[tab]` untuk validasi params).
 */

export type InboxTab = 'semua' | 'approval' | 'task' | 'dokumen'

export const INBOX_TABS: { key: InboxTab; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'approval', label: 'Approval' },
  { key: 'task', label: 'Task' },
  { key: 'dokumen', label: 'Dokumen' },
]

export function isInboxTab(value: string): value is InboxTab {
  return INBOX_TABS.some((tab) => tab.key === value)
}
