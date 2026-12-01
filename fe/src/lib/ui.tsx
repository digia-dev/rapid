'use client'

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { X, Check, AlertTriangle, Info } from 'lucide-react'

type OvOptions = { w?: 'w' | 'xw'; dr?: boolean }

type Overlay = { id: number; render: (close: () => void) => React.ReactNode; options: OvOptions }

type UIContextValue = {
  openOverlay: (render: (close: () => void) => React.ReactNode, options?: OvOptions) => number
  closeOverlay: (id?: number) => void
  modal: (title: string, body: React.ReactNode, footer?: React.ReactNode, options?: OvOptions) => number
  confirm: (title: string, message: string, onConfirm: () => void, label?: string) => void
  askReason: (title: string, onConfirm: (reason: string) => void, label?: string) => void
  toast: (message: string, type?: 'ok' | 'err' | 'warn' | 'info', sub?: string) => void
}

const UIContext = createContext<UIContextValue | null>(null)

let overlaySeq = 1

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [overlays, setOverlays] = useState<Overlay[]>([])
  const [toasts, setToasts] = useState<{ id: number; message: string; sub?: string; type: 'ok' | 'err' | 'warn' | 'info' }[]>([])
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const toast = useCallback((message: string, type: 'ok' | 'err' | 'warn' | 'info' = 'ok', sub?: string) => {
    const id = overlaySeq++
    setToasts((list) => [...list, { id, message, sub, type }])
    setTimeout(() => dismiss(id), 3800)
  }, [dismiss])

  const closeOverlay = useCallback((id?: number) => {
    setOverlays((list) => (id ? list.filter((o) => o.id !== id) : list.slice(0, -1)))
  }, [])

  const openOverlay = useCallback((render: (close: () => void) => React.ReactNode, options: OvOptions = {}) => {
    const id = overlaySeq++
    setOverlays((list) => [...list, { id, render, options }])
    return id
  }, [])

  const modal = useCallback(
    (title: string, body: React.ReactNode, footer?: React.ReactNode, options: OvOptions = {}) =>
      openOverlay(
        (close) => (
          <>
            <div className="mh">
              <h3>{title}</h3>
              <button className="ib" onClick={close} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>
            <div className="mbd">{body}</div>
            <div className="mf">
              {footer ?? (
                <button className="btn" onClick={close}>
                  Tutup
                </button>
              )}
            </div>
          </>
        ),
        options,
      ),
    [openOverlay],
  )

  const confirm = useCallback(
    (title: string, message: string, onConfirm: () => void, label = 'Hapus') =>
      openOverlay(
        (close) => (
          <>
            <div className="mh">
              <h3>{title}</h3>
              <button className="ib" onClick={close} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>
            <div className="mbd">
              <p style={{ margin: 0 }}>{message}</p>
            </div>
            <div className="mf">
              <button className="btn" onClick={close}>
                Batal
              </button>
              <button
                className="btn dng"
                onClick={() => {
                  close()
                  onConfirm()
                }}
              >
                {label}
              </button>
            </div>
          </>
        ),
        {},
      ),
    [openOverlay],
  )

  const askReason = useCallback(
    (title: string, onConfirm: (reason: string) => void, label = 'Konfirmasi') =>
      openOverlay(
        (close) => (
          <>
            <div className="mh">
              <h3>{title}</h3>
              <button className="ib" onClick={close} aria-label="Tutup">
                <X size={16} />
              </button>
            </div>
            <div className="mbd">
              <div className="fld">
                <label>
                  Alasan <span className="req">*</span>
                </label>
                <textarea className="fi" id="reason-input" placeholder="Jelaskan alasan (dicatat di log aktivitas)" />
                <div className="hint">Alasan wajib diisi dan tercatat pada aktivitas project.</div>
              </div>
            </div>
            <div className="mf">
              <button className="btn" onClick={close}>
                Batal
              </button>
              <button
                className="btn pri"
                onClick={() => {
                  const el = document.getElementById('reason-input') as HTMLTextAreaElement | null
                  const value = (el?.value || '').trim()
                  if (!value) {
                    toast('Alasan wajib diisi', 'err')
                    return
                  }
                  close()
                  onConfirm(value)
                }}
              >
                {label}
              </button>
            </div>
          </>
        ),
        {},
      ),
    [openOverlay, toast],
  )

  const value = useMemo(() => ({ openOverlay, closeOverlay, modal, confirm, askReason, toast }), [openOverlay, closeOverlay, modal, confirm, askReason, toast])

  return (
    <UIContext.Provider value={value}>
      {children}
      {overlays.map((o) => (
        <OverlayShell key={o.id} options={o.options} onClose={() => closeOverlay(o.id)}>
          {o.render(() => closeOverlay(o.id))}
        </OverlayShell>
      ))}
      <div id="toasts" aria-live="polite">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </UIContext.Provider>
  )
}

function OverlayShell({ options, onClose, children }: { options: OvOptions; onClose: () => void; children: React.ReactNode }) {
  const [show, setShow] = useState(false)
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShow(true)))
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return (
    <div
      className={`ov ${options.dr ? 'dr' : ''} ${show ? 'show' : ''}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={`panel ${options.w || ''}`} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  )
}

function ToastItem({ toast, onClose }: { toast: { message: string; sub?: string; type: string }; onClose: () => void }) {
  const [show, setShow] = useState(false)
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShow(true)))
    return () => cancelAnimationFrame(frame)
  }, [])
  const Icon = toast.type === 'err' ? X : toast.type === 'warn' ? AlertTriangle : toast.type === 'info' ? Info : Check
  return (
    <div className={`toast ${toast.type === 'ok' ? '' : toast.type} ${show ? 'show' : ''}`}>
      <span className="ck">
        <Icon size={12} />
      </span>
      <div className="sp">
        <b>{toast.message}</b>
        {toast.sub ? (
          <div className="mu" style={{ fontSize: 12 }}>
            {toast.sub}
          </div>
        ) : null}
      </div>
      <button className="ib" style={{ width: 22, height: 22 }} onClick={onClose} aria-label="Tutup notifikasi">
        <X size={12} />
      </button>
    </div>
  )
}

export function useUI() {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI harus dipakai di dalam UIProvider')
  return ctx
}
