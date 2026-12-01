import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  Database,
  FolderKanban,
  Home,
  Settings,
  Sparkles,
} from 'lucide-react'

/**
 * Navigasi utama MDP — satu sumber untuk sidebar, breadcrumb, dan pencarian.
 * Menu hanya dirender bila role pengguna ada di {@link NavItem.roles}.
 */

export type NavRole = 'Director' | 'Manager' | 'Staff' | 'Admin'

export type NavGroup = {
  key: string
  label: string
  /** Satu navigasi = satu halaman (deduplikasi menu lama). */
  href: string
}

export type NavItem = {
  key: string
  title: string
  icon: LucideIcon
  groups: NavGroup[]
  roles: NavRole[]
}

const ALL_ROLES: NavRole[] = ['Director', 'Manager', 'Staff', 'Admin']

export const NAV: NavItem[] = [
  {
    key: 'beranda',
    title: 'Beranda',
    icon: Home,
    roles: ALL_ROLES,
    groups: [
      { key: 'ringkasan', label: 'Ringkasan', href: '/beranda/ringkasan' },
      { key: 'inbox', label: 'Inbox', href: '/beranda/inbox' },
      { key: 'aktivitas', label: 'Aktivitas', href: '/beranda/aktivitas' },
    ],
  },
  {
    key: 'project',
    title: 'Project',
    icon: FolderKanban,
    roles: ALL_ROLES,
    groups: [
      { key: 'all', label: 'Semua Project', href: '/project/all' },
      { key: 'board', label: 'Papan Stage', href: '/project/board' },
      { key: 'mywork', label: 'Task Saya', href: '/project/mywork' },
      { key: 'workorders', label: 'Work Order', href: '/project/workorders' },
    ],
  },
  {
    key: 'laporan',
    title: 'Laporan',
    icon: BarChart3,
    roles: ['Director', 'Manager', 'Admin'],
    groups: [
      { key: 'index', label: 'Semua Laporan', href: '/laporan' },
      { key: 'project', label: 'Performa Project', href: '/laporan/project' },
      { key: 'delivery', label: 'Performa Delivery', href: '/laporan/delivery' },
      { key: 'task', label: 'Task & Beban Kerja', href: '/laporan/task' },
      { key: 'approval', label: 'Approval', href: '/laporan/approval' },
      { key: 'customer', label: 'Customer', href: '/laporan/customer' },
      { key: 'audit', label: 'Log Aktivitas', href: '/laporan/audit' },
    ],
  },
  {
    key: 'database',
    title: 'Database',
    icon: Database,
    roles: ALL_ROLES,
    groups: [
      { key: 'customers', label: 'Customer', href: '/database/customers' },
      { key: 'vendors', label: 'Vendor', href: '/database/vendor' },
      { key: 'services', label: 'Layanan', href: '/database/service/catalog' },
      { key: 'documents', label: 'Dokumen', href: '/database/documents' },
      { key: 'assets', label: 'Aset', href: '/database/assets' },
    ],
  },
  {
    key: 'pengaturan',
    title: 'Pengaturan',
    icon: Settings,
    roles: ['Director', 'Admin'],
    groups: [
      { key: 'integrasi', label: 'Integrasi', href: '/pengaturan/integrasi' },
      { key: 'users', label: 'Pengguna & Role', href: '/pengaturan/users' },
      { key: 'workflow', label: 'Alur & Nomor', href: '/pengaturan/workflow' },
      { key: 'org', label: 'Company & Branding', href: '/pengaturan/org' },
    ],
  },
]

/** Menu yang boleh dilihat user dengan role tertentu. */
export function navForRole(role?: string | null): NavItem[] {
  if (!role) return []
  return NAV.filter((item) => item.roles.includes(role as NavRole))
}

/** Menu + sub-menu yang aktif berdasarkan pathname (mis. `/project/all`). */
export function activeNav(pathname: string) {
  const segments = pathname.replace(/^\//, '').split('/').filter(Boolean)
  const key = segments[0] || 'beranda'
  const item = NAV.find((n) => n.key === key)
  const group = item?.groups.find((g) => g.href === pathname) || item?.groups.find((g) => segments[1] && g.href.includes(`/${segments[1]}`))
  return { item, group }
}
