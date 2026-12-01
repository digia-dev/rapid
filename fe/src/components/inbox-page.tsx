'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { InboxView } from '@/components/inbox'
import { WorkOrderPopup } from '@/components/work-order-popup'
import { isInboxTab, type InboxTab } from '@/lib/inbox-tabs'

/**
 * `/beranda/inbox` — satu inbox untuk approval, task, dan dokumen.
 * Mendukung `?tab=` (tab awal) dan `?open=<id work order>` (langsung membuka popup WO).
 */
export function InboxPage() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const openWo = searchParams.get('open')
  const initialTab: InboxTab = tabParam && isInboxTab(tabParam) ? tabParam : 'semua'
  const [tab, setTab] = useState<InboxTab>(initialTab)

  // Tab aktif dicerminkan ke URL (`?tab=`) agar bisa dibagikan dan tetap konsisten saat dimuat ulang.
  useEffect(() => {
    if (tab === initialTab) return
    const next = new URLSearchParams(searchParams.toString())
    if (tab === 'semua') next.delete('tab')
    else next.set('tab', tab)
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const closeWo = () => {
    const next = new URLSearchParams(searchParams.toString())
    next.delete('open')
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  return (
    <>
      <InboxView key={initialTab} initialTab={initialTab} onTabChange={setTab} />
      {openWo ? <WorkOrderPopup id={openWo} onClose={closeWo} /> : null}
    </>
  )
}
