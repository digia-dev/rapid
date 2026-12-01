'use client'

import { CATEGORY_COLORS, titleCase } from '@/lib/format'
import { Badge } from './atoms'

export function CategoryBadge({ category, short }: { category?: string | null; short?: boolean }) {
  const color = CATEGORY_COLORS[String(category || '').toUpperCase()] || '#5E6C84'
  return (
    <span className="badge" style={{ background: `${color}1F`, color }}>
      {short ? String(category || '').slice(0, 8) : titleCase(String(category || '—'))}
    </span>
  )
}

export function TeamBadge({ team }: { team: string }) {
  return <Badge label={team} color="blue" />
}

export { CATEGORY_COLORS, titleCase }
