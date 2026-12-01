'use client'

import React from 'react'
import Link from 'next/link'
import { ChevronsUp, ChevronUp, Minus, ChevronDown, Inbox, CheckCircle2, SearchX, type LucideIcon } from 'lucide-react'
import { avatarColor, fmtDate, initials, PRIORITY, statusCls, titleCase } from '@/lib/format'

export function Avatar({ name, size }: { name?: string | null; size?: '' | 's' | 'l' }) {
  return (
    <span className={`av ${size || ''}`} style={{ background: name ? avatarColor(name) : '#8590A2' }} title={name || '—'}>
      {initials(name)}
    </span>
  )
}

export function Person({ name, size = 's' }: { name?: string | null; size?: '' | 's' | 'l' }) {
  return (
    <span className="row">
      <Avatar name={name} size={size} />
      <span>{name || '—'}</span>
    </span>
  )
}

export function Badge({ label, color }: { label: string; color?: string }) {
  return <span className={`badge b-${color || 'gray'}`}>{label}</span>
}

export function StatusBadge({ status, label, dot }: { status: string; label?: string; dot?: boolean }) {
  return (
    <span className={`badge b-${statusCls(status)}`}>
      {dot ? <span style={{ width: 6, height: 6, borderRadius: 3, background: 'currentColor', display: 'block' }} /> : null}
      {label || titleCase(status)}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: string }) {
  const p = PRIORITY[priority] || PRIORITY.Medium
  const Icon: LucideIcon = p.icon === 'chevrons-up' ? ChevronsUp : p.icon === 'chevron-up' ? ChevronUp : p.icon === 'chevron-down' ? ChevronDown : Minus
  return (
    <span className="pr">
      <span style={{ color: p.color, display: 'inline-flex' }}>
        <Icon size={14} />
      </span>
      {priority}
    </span>
  )
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="prog">
      <div className="bar">
        <i className={value >= 100 ? 'ok' : ''} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <span>{value}%</span>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="ph">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="hide-sm">{subtitle}</p> : null}
      </div>
      <div className="acts">{actions}</div>
    </div>
  )
}

export function Card({ title, action, children, np, className }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; np?: boolean; className?: string }) {
  return (
    <div className={`card ${className || ''}`}>
      {title ? (
        <div className="ch">
          <h3>{title}</h3>
          {action}
        </div>
      ) : null}
      <div className={`cb ${np ? 'np' : ''}`}>{children}</div>
    </div>
  )
}

export function Kpi({ label, value, icon: Icon, color, trend, up = true }: { label: string; value: React.ReactNode; icon: LucideIcon; color: string; trend?: [string, string]; up?: boolean }) {
  return (
    <div className="kpi">
      <div className="top">
        <span>{label}</span>
        <span className="ico" style={{ background: `${color}22`, color }}>
          <Icon size={18} />
        </span>
      </div>
      <div className="n">{value}</div>
      {trend ? (
        <div className={`tr ${up ? 'up' : 'dn'}`}>
          <b>
            {up ? '▲' : '▼'} {trend[0]}
          </b>{' '}
          {trend[1]}
        </div>
      ) : (
        <div className="tr">&nbsp;</div>
      )}
    </div>
  )
}

export function Empty({ title, desc, icon: Icon = Inbox, children }: { title: string; desc?: string; icon?: LucideIcon; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <Icon size={32} />
      <b>{title}</b>
      {desc ? <div className="hide-sm">{desc}</div> : null}
      {children ? <div style={{ marginTop: 12 }}>{children}</div> : null}
    </div>
  )
}

export function EmptySearch({ query, onReset }: { query?: string; onReset?: () => void }) {
  return (
    <div className="empty">
      <SearchX size={32} />
      <b>Tidak ada hasil</b>
      <div>{query ? `Tidak ada data untuk “${query}”.` : 'Coba ubah kata kunci atau filter.'}</div>
      {onReset ? (
        <div style={{ marginTop: 12 }}>
          <button className="btn" onClick={onReset}>
            Reset filter
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function Tabs({ items, current, href }: { items: { key: string; label: string }[]; current: string; href: (key: string) => string }) {
  return (
    <div className="tabs">
      {items.map((item) => (
        <Link key={item.key} href={href(item.key)} className={item.key === current ? 'on' : ''}>
          {item.label}
        </Link>
      ))}
    </div>
  )
}

export function DateCell({ value, overdue }: { value?: string | null; overdue?: boolean }) {
  return <span className={overdue ? 'dn fw' : ''}>{fmtDate(value)}</span>
}

export function Skeleton({ height = 16, width }: { height?: number; width?: number | string }) {
  return <div className="sk" style={{ height, width }} />
}

export function PageSkeleton() {
  return (
    <>
      <Skeleton height={28} width={240} />
      <div style={{ height: 10 }} />
      <Skeleton height={14} width={380} />
      <div style={{ height: 22 }} />
      <div className="grid g6 mb">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} height={104} />
        ))}
      </div>
      <div className="grid g2">
        <Skeleton height={300} />
        <Skeleton height={300} />
      </div>
    </>
  )
}

export function InfoCheck() {
  return <CheckCircle2 size={14} />
}

export function KeyValue({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="dl">
      {rows.map(([k, v], i) => (
        <React.Fragment key={`${k}-${i}`}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </React.Fragment>
      ))}
    </dl>
  )
}
