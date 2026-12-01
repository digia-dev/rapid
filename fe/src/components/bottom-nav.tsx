'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Database, FolderKanban, Home, Inbox, BarChart3 } from 'lucide-react'
import { useInbox } from '@/lib/inbox'

/** Navigasi bawah khusus mobile: 5 tujuan utama yang paling sering dipakai saat monitoring. */
export function BottomNav() {
  const pathname = usePathname()
  const { counts, ready } = useInbox()
  const inboxCount = counts.approval + counts.task + counts.dokumen

  const items = [
    { key: 'beranda', label: 'Beranda', href: '/beranda/ringkasan', icon: Home },
    { key: 'project', label: 'Project', href: '/project/board', icon: FolderKanban },
    { key: 'inbox', label: 'Inbox', href: '/beranda/inbox', icon: Inbox, badge: ready ? inboxCount : 0 },
    { key: 'database', label: 'Database', href: '/database/customers', icon: Database },
    { key: 'laporan', label: 'Laporan', href: '/laporan', icon: BarChart3 },
  ]

  return (
    <nav className="mnav" aria-label="Navigasi bawah">
      {items.map((item) => {
        const active = pathname.startsWith(`/${item.key}`)
        return (
          <Link key={item.key} href={item.href} className={active ? 'on' : ''} aria-current={active ? 'page' : undefined}>
            <span className="ico">
              <item.icon size={20} />
              {item.badge ? <i className="mnav-badge">{item.badge > 99 ? '99+' : item.badge}</i> : null}
            </span>
            <span>{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
