'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Plus } from 'lucide-react'
import { Popover } from './shell'

/** Tombol "Buat" yang menyesuaikan konteks halaman — bukan selalu work order. */

type CreateAction = { label: string; hint: string; href: string }

const DEFAULTS: CreateAction[] = [
  { label: 'Work Order', hint: 'Order pekerjaan untuk project', href: '/project/workorders?new=1' },
  { label: 'Project', hint: 'Project baru untuk pelanggan', href: '/project/all?new=1' },
]

const BY_MODULE: Record<string, CreateAction[]> = {
  beranda: DEFAULTS,
  project: DEFAULTS,
  database: [
    { label: 'Customer', hint: 'Pelanggan baru', href: '/database/customers?new=1' },
    { label: 'Dokumen', hint: 'Dokumen project', href: '/database/documents?new=1' },
    { label: 'Aset', hint: 'Register aset', href: '/database/assets?new=1' },
    ...DEFAULTS,
  ],
}

export function CreateButton({ moduleKey }: { moduleKey: string }) {
  const router = useRouter()
  const ref = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const actions = BY_MODULE[moduleKey] || DEFAULTS

  return (
    <>
      <button
        ref={ref}
        className="btn pri"
        aria-haspopup="menu"
        onClick={() => setAnchor(anchor ? null : ref.current?.getBoundingClientRect() || null)}
      >
        <Plus size={16} />
        <span className="bt">Buat</span>
        <ChevronDown size={12} />
      </button>
      {anchor ? (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} width={230}>
          {actions.map((action) => (
            <button
              key={action.href}
              onClick={() => {
                setAnchor(null)
                router.push(action.href)
              }}
            >
              <Plus size={14} />
              <span>
                {action.label}
                <small className="mu" style={{ display: 'block', fontWeight: 400 }}>
                  {action.hint}
                </small>
              </span>
            </button>
          ))}
        </Popover>
      ) : null}
    </>
  )
}
