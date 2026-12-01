'use client'

import { useEffect, useState } from 'react'
import { useUI } from '@/lib/ui'
import { api } from '@/lib/api'
import type { Meta } from '@/lib/types'

export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(null)
  useEffect(() => {
    api
      .get<Meta>('/api/options')
      .then(setMeta)
      .catch(() => setMeta(null))
  }, [])
  return meta
}

export type FieldDef = {
  name: string
  label: string
  type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'textarea' | 'select' | 'checks'
  required?: boolean
  full?: boolean
  value?: string | number | null
  values?: string[]
  placeholder?: string
  hint?: string
  options?: { value: string; label: string }[]
  disabled?: boolean
}

export function FormModal({
  title,
  fields,
  submitLabel = 'Simpan',
  extra,
  intro,
  onSubmit,
  onClose,
  wide,
}: {
  title: string
  fields: FieldDef[]
  submitLabel?: string
  extra?: React.ReactNode
  intro?: React.ReactNode
  onSubmit: (values: Record<string, string | string[]>) => Promise<void> | void
  onClose: () => void
  wide?: boolean
}) {
  const { toast } = useUI()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.filter((f) => f.type !== 'checks').map((f) => [f.name, f.value === null || f.value === undefined ? '' : String(f.value)])),
  )
  const [checks, setChecks] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(fields.filter((f) => f.type === 'checks').map((f) => [f.name, f.values || []])),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const local: Record<string, string> = {}
    for (const f of fields) {
      if (f.required && !String(values[f.name] || '').trim()) local[f.name] = `${f.label} wajib diisi`
    }
    if (Object.keys(local).length) {
      setErrors(local)
      return
    }
    setBusy(true)
    try {
      await onSubmit({ ...values, ...checks })
      onClose()
    } catch (error) {
      const err = error as { message?: string; details?: Record<string, string> | null }
      if (err.details) setErrors(err.details)
      toast(err.message || 'Gagal menyimpan data', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="mh">
        <h3>{title}</h3>
        <button type="button" className="ib" onClick={onClose} aria-label="Tutup">
          ×
        </button>
      </div>
      <div className="mbd" style={{ width: wide ? undefined : undefined }}>
        {intro}
        <div className="fg">
          {fields.map((f) => (
            <div key={f.name} className={`fld ${f.full ? 'full' : ''}`}>
              <label htmlFor={`f-${f.name}`}>
                {f.label} {f.required ? <span className="req">*</span> : null}
              </label>
              {f.type === 'select' ? (
                <select
                  id={`f-${f.name}`}
                  className="fi"
                  value={values[f.name] || ''}
                  disabled={f.disabled}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                >
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  id={`f-${f.name}`}
                  className="fi"
                  value={values[f.name] || ''}
                  disabled={f.disabled}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                />
              ) : f.type === 'checks' ? (
                <div>
                  {f.options?.map((o) => (
                    <label className="chk" key={o.value}>
                      <input
                        type="checkbox"
                        checked={(checks[f.name] || []).includes(o.value)}
                        onChange={(e) =>
                          setChecks((c) => {
                            const list = c[f.name] || []
                            return { ...c, [f.name]: e.target.checked ? [...list, o.value] : list.filter((x) => x !== o.value) }
                          })
                        }
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <input
                  id={`f-${f.name}`}
                  className="fi"
                  type={f.type || 'text'}
                  value={values[f.name] || ''}
                  disabled={f.disabled}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                />
              )}
              {errors[f.name] ? <div className="hint err">{errors[f.name]}</div> : f.hint ? <div className="hint">{f.hint}</div> : null}
            </div>
          ))}
        </div>
        {extra}
      </div>
      <div className="mf">
        <button type="button" className="btn" onClick={onClose}>
          Batal
        </button>
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? 'Menyimpan…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export function optionsFrom<T>(rows: T[] | null | undefined, value: (r: T) => string, label: (r: T) => string) {
  return (rows || []).map((r) => ({ value: value(r), label: label(r) }))
}
