'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ListChecks,
  Menu,
  Network,
  Search,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api, qs } from '@/lib/api'
import { NAV, activeNav, navForRole } from '@/lib/nav'
import { CreateButton } from './create-button'
import { BottomNav } from './bottom-nav'
import { Avatar, Badge, Empty, Skeleton } from './atoms'
import { fmtDate, fmtDateTime, avatarColor, initials, statusCls } from '@/lib/format'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type Column<T> = {
  key: string
  title: string
  width?: string
  value?: (row: T) => string | number | null | undefined
  render?: (row: T) => React.ReactNode
  csv?: (row: T) => string | number | null | undefined
  noCsv?: boolean
  className?: string
  noSort?: boolean
}

export type RemoteTableProps<T> = {
  tableKey: string
  columns: Column<T>[]
  endpoint: string
  params?: Record<string, string | number | boolean | undefined | null>
  idOf: (row: T) => string
  searchPlaceholder?: string
  filters?: { key: string; label: string; options: { value: string; label: string }[] }[]
  pageSize?: number
  href?: (row: T) => string
  bulk?: { label: string; icon?: LucideIcon; onClick: (ids: string[]) => void }[]
  tools?: React.ReactNode
  media?: (row: T) => React.ReactNode
  /** Kartu ringkas untuk layar sempit; bila kosong, kolom pertama–keempat dipakai otomatis. */
  card?: (row: T) => React.ReactNode
  emptyTitle?: string
  /** Kolom aksi per baris (mis. tombol hapus). */
  actions?: (row: T) => React.ReactNode
  /** Bila diisi, klik baris memanggil ini (mis. membuka popup) sebagai alternatif `href`. */
  onRowClick?: (row: T) => void
  /** Ubah nilai untuk memuat ulang data tanpa mengubah filter. */
  reloadKey?: number
  onLoaded?: (data: { rows: T[]; total: number }) => void
}

/* ------------------------------------------------------------------ */
/* Data hooks                                                          */
/* ------------------------------------------------------------------ */

export function useRemoteList<T>(endpoint: string, params: Record<string, string | number | boolean | undefined | null>) {
  const [state, setState] = useState<{ loading: boolean; data: (T & { rows: unknown[]; total: number }) | null; error: string | null }>({ loading: true, data: null, error: null })
  const key = JSON.stringify(params)
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await api.get<T & { rows: unknown[]; total: number }>(`${endpoint}${qs(params)}`)
      setState({ loading: false, data, error: null })
    } catch (error) {
      setState({ loading: false, data: null, error: error instanceof Error ? error.message : 'Gagal memuat data' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, key])
  useEffect(() => {
    load()
  }, [load])
  return { ...state, reload: load }
}

/* ------------------------------------------------------------------ */
/* Table                                                               */
/* ------------------------------------------------------------------ */

export function RemoteTable<T>({
  tableKey,
  columns,
  endpoint,
  params = {},
  idOf,
  searchPlaceholder = 'Cari…',
  filters = [],
  pageSize = 10,
  href,
  bulk,
  tools,
  media,
  card,
  emptyTitle = 'Tidak ada data',
  actions,
  onRowClick,
  reloadKey,
  onLoaded,
}: RemoteTableProps<T>) {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [filterState, setFilterState] = useState<Record<string, string>>({})
  const [sort, setSort] = useState<{ key: string; dir: number } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filterSheet, setFilterSheet] = useState(false)
  const [debounced, setDebounced] = useState('')
  const router = useRouter()

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250)
    return () => clearTimeout(t)
  }, [q])

  const query = useMemo(
    () => ({ ...params, q: debounced, page, size: pageSize, ...filterState }),
    [params, debounced, page, pageSize, filterState],
  )
  const { data, loading, reload } = useRemoteList<{ rows: T[]; total: number; pages: number }>(endpoint, query)

  useEffect(() => {
    if (reloadKey === undefined) return
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey])

  useEffect(() => {
    if (data?.rows && onLoaded) onLoaded({ rows: data.rows, total: data.total })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const rows = useMemo(() => {
    const list = data?.rows || []
    if (!sort) return list
    const column = columns.find((c) => c.key === sort.key)
    if (!column?.value) return list
    return [...list].sort((a, b) => {
      const av = column.value!(a)
      const bv = column.value!(b)
      if (av === bv) return 0
      if (av === null || av === undefined) return 1
      if (bv === null || bv === undefined) return -1
      return (av > bv ? 1 : -1) * sort.dir
    })
  }, [data, sort, columns])

  const pages = data?.pages || 1
  const total = data?.total || 0

  const reset = () => {
    setQ('')
    setFilterState({})
    setPage(1)
    reload()
  }

  const exportCsv = () => {
    const cols = columns.filter((c) => !c.noCsv)
    const rowsToExport = rows.map((r) => cols.map((c) => (c.csv ? c.csv(r) : c.value ? c.value(r) : (r as Record<string, unknown>)[c.key])))
    const head = cols.map((c) => c.title.replace(/<[^>]+>/g, ''))
    const text = [head.map(quote).join(','), ...rowsToExport.map((r) => r.map((v) => quote(String(v ?? ''))).join(','))].join('\n')
    const blob = new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${tableKey}.csv`
    document.body.appendChild(link)
    link.click()
    setTimeout(() => {
      link.remove()
      URL.revokeObjectURL(link.href)
    }, 500)
  }

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(idOf(r)))
  const activeFilters = Object.values(filterState).filter(Boolean).length

  return (
    <>
      <div className="tb">
        <input className="inp q" placeholder={searchPlaceholder} value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        {filters.length ? (
          <button className="btn filter-btn" onClick={() => setFilterSheet(true)}>
            <ListChecks size={16} /> Filter{activeFilters > 0 ? ` (${activeFilters})` : ''}
          </button>
        ) : null}
        <div className="tb-desktop">
          {filters.map((f) => (
            <select
              key={f.key}
              className="inp"
              value={filterState[f.key] || ''}
              onChange={(e) => {
                setFilterState((s) => ({ ...s, [f.key]: e.target.value }))
                setPage(1)
              }}
            >
              <option value="">{f.label}: Semua</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ))}
        </div>
        <span className="sp" />
        {tools}
        <button className="btn" onClick={exportCsv}>
          <Download size={16} />
          <span className="bt">Ekspor CSV</span>
        </button>
      </div>
      {filterSheet ? (
        <div className="sheet" role="dialog" aria-modal="true" aria-label="Filter" onMouseDown={(event) => event.target === event.currentTarget && setFilterSheet(false)}>
          <div className="sheet-in sheet-bottom">
            <h3>Filter</h3>
            <div className="sheet-body">
              {filters.map((f) => (
                <div className="fld" key={f.key}>
                  <label>{f.label}</label>
                  <select
                    className="fi"
                    value={filterState[f.key] || ''}
                    onChange={(e) => {
                      setFilterState((s) => ({ ...s, [f.key]: e.target.value }))
                      setPage(1)
                    }}
                  >
                    <option value="">Semua</option>
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="sheet-foot">
              <button
                className="btn"
                onClick={() => {
                  setFilterState({})
                  setPage(1)
                  setFilterSheet(false)
                }}
              >
                Reset
              </button>
              <button className="btn pri" onClick={() => setFilterSheet(false)}>
                Terapkan
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {loading && !data ? (
        <div className="tw" style={{ padding: 16 }}>
          <Skeleton height={22} />
          <div style={{ height: 8 }} />
          <Skeleton height={22} />
          <div style={{ height: 8 }} />
          <Skeleton height={22} />
        </div>
      ) : !rows.length ? (
        <div className="tw">
          {Empty && <Empty title={emptyTitle} desc="Coba ubah kata kunci atau filter." />}
          <div style={{ textAlign: 'center', paddingBottom: 20 }}>
            <button className="btn" onClick={reset}>
              Reset filter
            </button>
          </div>
        </div>
      ) : (
        <div className="tw tw-desktop">
          {bulk && selected.size > 0 ? (
            <div className="bulk">
              <span>{selected.size} dipilih</span>
              {bulk.map((b) => (
                <button key={b.label} className="btn sm" onClick={() => b.onClick([...selected])}>
                  {b.icon ? <b.icon size={12} /> : null}
                  {b.label}
                </button>
              ))}
              <button className="btn sm gh" onClick={() => setSelected(new Set())}>
                Bersihkan
              </button>
            </div>
          ) : null}
          <table className="t rows-card">
            <thead>
              <tr>
                {bulk ? (
                  <th style={{ width: 34 }}>
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) => {
                        setSelected((s) => {
                          const next = new Set(s)
                          rows.forEach((r) => (e.target.checked ? next.add(idOf(r)) : next.delete(idOf(r))))
                          return next
                        })
                      }}
                    />
                  </th>
                ) : null}
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={!c.noSort && c.value ? 'sr' : ''}
                    style={c.width ? { width: c.width } : undefined}
                    onClick={() => {
                      if (c.noSort || !c.value) return
                      setSort((s) => (s?.key === c.key ? { key: c.key, dir: -s.dir } : { key: c.key, dir: 1 }))
                    }}
                  >
                    {c.title}
                    {sort?.key === c.key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}
                  </th>
                ))}
                {actions ? <th style={{ width: 56 }} aria-label="Aksi" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const target = href?.(row)
                const clickable = Boolean(target || onRowClick)
                return (
                  <tr
                    key={idOf(row)}
                    data-href={target}
                    style={clickable ? { cursor: 'pointer' } : undefined}
                    onClick={(e) => {
                      if (!clickable) return
                      const el = e.target as HTMLElement
                      if (el.closest('a,button,input,select,label')) return
                      if (onRowClick) onRowClick(row)
                      else if (target) router.push(target)
                    }}
                  >
                    {bulk ? (
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected.has(idOf(row))}
                          onChange={(e) => {
                            setSelected((s) => {
                              const next = new Set(s)
                              if (e.target.checked) next.add(idOf(row))
                              else next.delete(idOf(row))
                              return next
                            })
                          }}
                        />
                      </td>
                    ) : null}
                    {media ? <td className="nw">{media(row)}</td> : null}
                    {columns.map((c) => (
                      <td key={c.key} className={c.className || ''}>
                        {c.render ? c.render(row) : String(c.value ? (c.value(row) ?? '—') : ((row as Record<string, unknown>)[c.key] ?? '—'))}
                      </td>
                    ))}
                    {actions ? (
                      <td className="nw" onClick={(event) => event.stopPropagation()}>
                        {actions(row)}
                      </td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="mcards">
            {rows.map((row) => {
              const target = href?.(row)
              const titleCol = columns.find((c) => c.key === 'name' || c.key === 'title') || columns[0]
              const detailCols = columns.filter((c) => c !== titleCol).slice(1, 3)
              return (
                <div
                  key={`card-${idOf(row)}`}
                  className="mcard"
                  role={target ? 'link' : undefined}
                  tabIndex={target ? 0 : undefined}
                  onClick={() => target && router.push(target)}
                  onKeyDown={(event) => {
                    if (target && (event.key === 'Enter' || event.key === ' ')) router.push(target)
                  }}
                >
                  {card ? (
                    card(row)
                  ) : (
                    <>
                      <div className="m2">{titleCol.render ? titleCol.render(row) : String(titleCol.value?.(row) ?? (row as Record<string, unknown>)[titleCol.key] ?? '—')}</div>
                      <div className="m4">
                        {detailCols.map((c) => (
                          <span key={c.key}>{c.render ? c.render(row) : String(c.value?.(row) ?? (row as Record<string, unknown>)[c.key] ?? '—')}</span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <div className="pg">
            <span>
              Menampilkan {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} dari {total}
            </span>
            <div className="pgs">
              <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Sebelumnya">
                <ChevronLeft size={12} />
              </button>
              {Array.from({ length: pages }, (_, i) => i + 1)
                .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
                .map((p) => (
                  <button key={p} className={`btn sm ${p === page ? 'pri' : ''}`} onClick={() => setPage(p)}>
                    {p}
                  </button>
                ))}
              <button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Berikutnya">
                <ChevronRight size={12} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function quote(value: string) {
  return `"${String(value).replace(/"/g, '""')}"`
}

/* ------------------------------------------------------------------ */
/* Popover / Dropdown                                                  */
/* ------------------------------------------------------------------ */

export function Popover({ anchor, onClose, children, width }: { anchor: DOMRect | null; onClose: () => void; children: React.ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  if (!anchor) return null
  const top = anchor.bottom + window.scrollY + 4
  const left = Math.max(8, Math.min(anchor.right + window.scrollX - (width || 200), window.innerWidth - (width || 200) - 8))
  return (
    <div ref={ref} className="pop" style={{ top, left, minWidth: width || 200 }}>
      {children}
    </div>
  )
}

export function RowMenu({ items }: { items: { label: string; icon?: LucideIcon; onClick: () => void; danger?: boolean; separator?: boolean }[] }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  return (
    <>
      <button
        className="ib"
        aria-label="Menu aksi"
        onClick={(e) => {
          e.stopPropagation()
          setAnchor((e.currentTarget as HTMLElement).getBoundingClientRect())
        }}
      >
        <ChevronDown size={16} style={{ transform: 'rotate(90deg)' }} />
      </button>
      {anchor ? (
        <div onClick={(e) => e.stopPropagation()}>
          <Popover anchor={anchor} onClose={() => setAnchor(null)}>
            {items.map((item, i) =>
              item.separator ? (
                <hr key={i} />
              ) : (
                <button
                  key={i}
                  className={item.danger ? 'dng' : ''}
                  onClick={() => {
                    setAnchor(null)
                    item.onClick()
                  }}
                >
                  {item.icon ? <item.icon size={14} /> : <ChevronRight size={14} />}
                  {item.label}
                </button>
              ),
            )}
          </Popover>
        </div>
      ) : null}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Shell: sidebar + topbar + global search + notifications             */
/* ------------------------------------------------------------------ */

type SearchResult = { icon: string; title: string; sub: string; href: string }

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, logout, pendingApprovals } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  type NotifRow = { id: string; title: string; ref: string; date: string | null; workOrderId?: string | null }
  const [notifs, setNotifs] = useState<NotifRow[]>([])
  const [clock, setClock] = useState('')
  const [searchSheet, setSearchSheet] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const sheetRef = useRef<HTMLInputElement>(null)

  const segments = pathname.replace(/^\//, '').split('/').filter(Boolean)
  const visibleNav = useMemo(() => navForRole(user?.role), [user?.role])
  const { item: navItem, group: navGroup } = activeNav(pathname)
  const nav = navItem ?? visibleNav[0] ?? NAV[0]
  const subKey = navGroup?.key ?? nav.groups[0].key

  useEffect(() => {
    const stored = window.localStorage.getItem('mdp.sidebar')
    if (stored === 'collapsed') setCollapsed(true)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!user) return
    api
      .get<{ rows: NotifRow[] }>('/api/approvals?status=pending&size=6')
      .then((d) => setNotifs(d.rows))
      .catch(() => setNotifs([]))
  }, [user, pathname])

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })), 60000)
    setClock(new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }))
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!search.trim()) {
      setResults([])
      return
    }
    const handle = setTimeout(async () => {
      try {
        const [wo, projects, customers] = await Promise.all([
          api.get<{ rows: { id: string; number: string; customerName: string; categoryLabel: string }[] }>(`/api/work-orders?q=${encodeURIComponent(search)}&size=4`),
          api.get<{ rows: { id: string; code: string; name: string }[] }>(`/api/projects?q=${encodeURIComponent(search)}&size=3`),
          api.get<{ rows: { id: string; name: string; customerId: string }[] }>(`/api/customers?q=${encodeURIComponent(search)}&size=3`),
        ])
        setResults([
          ...wo.rows.map((r) => ({ icon: 'wo', title: r.number, sub: `${r.customerName} · ${r.categoryLabel}`, href: `/project/workorders?q=${encodeURIComponent(r.number)}` })),
          ...projects.rows.map((r) => ({ icon: 'project', title: r.name, sub: r.code, href: `/project/detail/${r.id}/overview` })),
          ...customers.rows.map((r) => ({ icon: 'customer', title: r.name, sub: r.customerId, href: `/database/customer/${r.id}` })),
        ])
      } catch {
        setResults([])
      }
    }, 220)
    return () => clearTimeout(handle)
  }, [search])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toUpperCase()
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        e.preventDefault()
        searchRef.current?.focus()
      }
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotifOpen(false)
        setProfileOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const toggleCollapse = () => {
    setCollapsed((c) => {
      window.localStorage.setItem('mdp.sidebar', c ? '' : 'collapsed')
      return !c
    })
  }

  if (!user) return null

  return (
    <div className={`app ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'sopen' : ''}`}>
      <aside className="sidebar" aria-label="Navigasi utama">
        <div className="logo">
          {/* plain <img>: aset brand lokal, ukuran intrinsik dipakai apa adanya */}
          <img className="brand-logo" src="/brand/rapid-logo-blue.png" alt="Rapid Network" width={1080} height={514} />
          <div className="lbl">
            <b>Rapid Network</b>
            <small>Management Data Project</small>
          </div>
        </div>
        <nav className="nav" aria-label="Menu">
          {visibleNav.map((item) => {
            const active = nav.key === item.key
            return (
              <React.Fragment key={item.key}>
                <Link className={`ni ${active ? 'on' : ''}`} href={item.groups[0].href} title={item.title}>
                  <item.icon size={18} />
                  <span className="lbl">{item.title}</span>
                  <span className="chev lbl">
                    <ChevronRight size={14} />
                  </span>
                </Link>
                {active ? (
                  <div className="subnav">
                    {item.groups.map((group) => (
                      <Link key={group.key} href={group.href} className={pathname === group.href ? 'on' : ''}>
                        {group.label}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </React.Fragment>
            )
          })}
        </nav>
        <div className="sbf">
          <button className="usr" onClick={() => setProfileOpen((v) => !v)}>
            <Avatar name={user.name} size="l" />
            <span className="t lbl">
              <b>{user.name}</b>
              <span>
                {user.role} · {user.branchName || 'HQ'}
              </span>
            </span>
          </button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setMobileOpen(false)} />
      <div className="main">
        <header className="topbar">
          <button className="ib ml" onClick={() => setMobileOpen(true)} aria-label="Buka menu">
            <Menu size={18} />
          </button>
          <button className="ib" onClick={toggleCollapse} aria-label="Ciutkan sidebar">
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
          <nav className="crumb" aria-label="Breadcrumb">
            <span>Rapid Network</span>
            <ChevronRight size={12} />
            <Link href={nav.groups[0].href}>{nav.title}</Link>
            <ChevronRight size={12} />
            <b>{navGroup?.label || nav.groups[0].label}</b>
          </nav>
          <button className="ib msearch" onClick={() => setSearchSheet(true)} aria-label="Cari">
            <Search size={18} />
          </button>
          {searchSheet ? (
            <div className="sheet" role="dialog" aria-modal="true" aria-label="Cari" onMouseDown={(event) => event.target === event.currentTarget && setSearchSheet(false)}>
              <div className="sheet-in">
                <div className="srch">
                  <Search size={16} style={{ position: 'absolute', left: 10, top: 11 }} />
                  <input
                    ref={sheetRef}
                    autoFocus
                    placeholder="Cari work order, project, pelanggan…"
                    value={search}
                    autoComplete="off"
                    onChange={(event) => {
                      setSearch(event.target.value)
                      setSearchOpen(true)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && results[0]) {
                        setSearchSheet(false)
                        router.push(results[0].href)
                      }
                      if (event.key === 'Escape') setSearchSheet(false)
                    }}
                  />
                </div>
                <div className="sheet-results">
                  {results.length ? (
                    results.map((r) => (
                      <button
                        key={r.href}
                        className="di"
                        onClick={() => {
                          setSearchSheet(false)
                          router.push(r.href)
                        }}
                      >
                        {r.icon === 'customer' ? <Building2 size={16} /> : r.icon === 'project' ? <Network size={16} /> : <ListChecks size={16} />}
                        <div>
                          {r.title}
                          <small>{r.sub}</small>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="empty sm">{search.trim() ? `Tidak ada hasil untuk “${search}”` : 'Ketik untuk mencari.'}</div>
                  )}
                </div>
                <button className="btn" style={{ margin: 12 }} onClick={() => setSearchSheet(false)}>
                  Tutup
                </button>
              </div>
            </div>
          ) : null}
          <div className="srch">
            <Search size={16} style={{ position: 'absolute', left: 10, top: 9 }} />
            <input
              ref={searchRef}
              placeholder="Cari work order, project, pelanggan…  ( / )"
              value={search}
              autoComplete="off"
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
              onChange={(e) => {
                setSearch(e.target.value)
                setSearchOpen(true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results[0]) router.push(results[0].href)
              }}
            />
            {searchOpen && search.trim() ? (
              <div className="dd show">
                {results.length ? (
                  results.map((r) => (
                    <button key={r.href} className="di" onClick={() => router.push(r.href)}>
                      {r.icon === 'customer' ? <Building2 size={16} /> : r.icon === 'project' ? <Network size={16} /> : <ListChecks size={16} />}
                      <div>
                        {r.title}
                        <small>{r.sub}</small>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="empty sm">Tidak ada hasil untuk “{search}”</div>
                )}
              </div>
            ) : null}
          </div>
          <div className="ddw">
            <CreateButton moduleKey={nav.key} />
          </div>
          <div className="ddw">
            <button
              className="ib"
              aria-label="Notifikasi"
              onClick={() => {
                setNotifOpen((v) => !v)
                setProfileOpen(false)
              }}
            >
              <Bell size={16} />
              {pendingApprovals > 0 ? <span className="dot">{pendingApprovals}</span> : null}
            </button>
            {notifOpen ? (
              <div className="dd show" style={{ width: 360 }}>
                <div className="dh">
                  <span>
                    Notifikasi {pendingApprovals > 0 ? <Badge label={`${pendingApprovals} baru`} color="blue" /> : null}
                  </span>
                </div>
                {notifs.length ? (
                  notifs.map((n) => (
                    <Link key={n.id} className="di unread" href={n.workOrderId ? `/beranda/inbox?open=${n.workOrderId}` : '/beranda/inbox/approval'} style={{ color: 'inherit', textDecoration: 'none' }}>
                      <Bell size={16} />
                      <div>
                        {n.title}
                        <small>{fmtDate(n.date)}</small>
                      </div>
                    </Link>
                  ))
                ) : (
                  <div className="empty sm">Tidak ada approval menunggu.</div>
                )}
                <Link className="di" href="/beranda/inbox" style={{ justifyContent: 'center', color: 'var(--blue)', fontWeight: 600 }}>
                  Lihat semua approval
                </Link>
              </div>
            ) : null}
          </div>
          <div className="ddw">
            <button
              className="ib"
              aria-label="Profil"
              onClick={() => {
                setProfileOpen((v) => !v)
                setNotifOpen(false)
              }}
            >
              <span className="av s" style={{ background: avatarColor(user.name) }}>
                {initials(user.name)}
              </span>
            </button>
            {profileOpen ? (
              <div className="dd show">
                <div className="dh">
                  <div className="row">
                    <Avatar name={user.name} size="l" />
                    <div>
                      <b>{user.name}</b>
                      <div className="mu" style={{ fontWeight: 400 }}>
                        {user.role} · {user.email}
                      </div>
                      <div className="mu" style={{ fontWeight: 400, fontSize: 11 }}>
                        {clock}
                      </div>
                    </div>
                  </div>
                </div>
                <Link className="di" href="/pengaturan/integrasi" style={{ color: 'inherit', textDecoration: 'none' }}>
                  <Settings size={16} />
                  <div>Pengaturan</div>
                </Link>
                <button
                  className="di"
                  onClick={async () => {
                    setProfileOpen(false)
                    await logout()
                  }}
                >
                  <X size={16} />
                  <div>Keluar</div>
                </button>
              </div>
            ) : null}
          </div>
        </header>
        <main id="content">{children}</main>
        <BottomNav />
      </div>
    </div>
  )
}

export function StatusDot({ color }: { color: string }) {
  return <span style={{ width: 8, height: 8, borderRadius: 4, background: color, display: 'inline-block' }} />
}

export { statusCls, fmtDateTime }
