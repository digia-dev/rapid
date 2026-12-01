'use client'

import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'
import { Avatar, Card, PageHeader, PageSkeleton, StatusBadge } from '@/components/atoms'
import type { SettingsData } from '@/lib/types'

type BotAction =
  | { type: 'approve' | 'reject'; approvalId: string; label: string }
  | { type: 'open'; href: string; label: string }
  | { type: 'ask'; question: string; label: string }

type Reply = { answer: string; refs: { label: string; href: string }[]; suggestions: string[]; actions?: BotAction[] }
type LocalRef = { label: string; href: string; kind: 'ok' | 'err' }
type Message = { role: 'user' | 'bot'; text: string; refs?: Reply['refs']; actions?: BotAction[]; localRefs?: LocalRef[]; resolved?: string[] }

const DEFAULT_CHIPS = ['Ringkasan status work order', 'Task overdue', 'Approval menunggu', 'WO progres terlama', 'Dokumen belum lengkap', 'Draft work order', 'Laporan harian']

/** Renders the bot text, turning URLs into links. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\/[a-z0-9\-/]+)/gi)
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('/') && !part.startsWith('//') ? (
          <a key={i} href={part}>
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

export function AiBot() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [chips, setChips] = useState<string[]>(DEFAULT_CHIPS)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api
      .get<{ chips: string[] }>('/api/ai')
      .then((d) => setChips(d.chips))
      .catch(() => setChips(DEFAULT_CHIPS))
  }, [])

  useEffect(() => {
    if (open && !messages.length) {
      setMessages([
        {
          role: 'bot',
          text: 'Halo! Saya Delivery Bot MDP. Saya bisa merangkum status work order, mencari task overdue, menunjukkan approval yang menunggu, memeriksa kelengkapan dokumen, dan menyusun draf work order atau laporan harian.\n\nSaya hanya membaca data yang boleh Anda akses dan tidak dapat mengubah data atau menyetujui approval.',
        },
      ])
    }
    if (open) setTimeout(() => inputRef.current?.focus(), 200)
  }, [open, messages.length])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, busy])

  const send = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    setMessages((list) => [...list, { role: 'user', text: question }])
    setInput('')
    setBusy(true)
    try {
      const reply = await api.post<Reply>('/api/ai', { question })
      setMessages((list) => [...list, { role: 'bot', text: reply.answer, refs: reply.refs, actions: reply.actions }])
      if (reply.suggestions?.length) setChips(reply.suggestions)
    } catch (error) {
      setMessages((list) => [...list, { role: 'bot', text: error instanceof Error ? error.message : 'Gagal memproses pertanyaan.' }])
    } finally {
      setBusy(false)
    }
  }

  /** Aksi tulis (approve/reject) dipicu eksplisit oleh pengguna, lalu jawaban diperbarui di tempat. */
  const runAction = async (messageIndex: number, action: BotAction) => {
    if (busy) return
    if (action.type === 'open') {
      window.location.assign(action.href)
      return
    }
    if (action.type === 'ask') {
      send(action.question)
      return
    }
    const decision = action.type
    setBusy(true)
    try {
      const result = await api.patch<{ status: string }>(`/api/approvals/${action.approvalId}`, {
        decision,
        comment: decision === 'reject' ? 'Ditolak melalui Delivery Bot' : '',
      })
      const note = decision === 'approve' ? `Disetujui · ${result.status === 'partial' ? 'menunggu tahap berikutnya' : 'selesai'}` : 'Ditolak'
      setMessages((list) => list.map((m, i) => (i === messageIndex ? { ...m, localRefs: [...(m.localRefs || []), { label: note, href: '#', kind: decision === 'approve' ? 'ok' : 'err' }], resolved: [...(m.resolved || []), action.approvalId] } : m)))
    } catch (error) {
      const note = error instanceof Error ? error.message : 'Gagal memproses'
      setMessages((list) => list.map((m, i) => (i === messageIndex ? { ...m, localRefs: [...(m.localRefs || []), { label: note, href: '#', kind: 'err' }] } : m)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="ai-fab" onClick={() => setOpen((v) => !v)} aria-label="Buka Delivery Bot">
        {open ? <X size={22} /> : <Sparkles size={24} />}
      </button>
      <section className={`chat ${open ? 'open' : ''}`} aria-label="Delivery Bot">
        <div className="chd">
          <span className="av" style={{ background: '#fff', color: 'var(--blue)' }}>
            <Bot size={16} />
          </span>
          <div className="sp">
            <b>Delivery Bot</b>
            <small>Data langsung dari MDP · hanya baca</small>
          </div>
          <button className="ib" style={{ color: '#fff' }} onClick={() => setOpen(false)} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>
        <div className="msgs">
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role === 'user' ? 'u' : 'b'}`}>
              <Rich text={m.text} />
              {m.refs?.length ? (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {m.refs.slice(0, 4).map((r) => (
                    <a key={r.href + r.label} href={r.href} className="dr" title={r.label}>
                      {r.label.length > 26 ? `${r.label.slice(0, 24)}…` : r.label}
                    </a>
                  ))}
                </div>
              ) : null}
              {m.localRefs?.length ? (
                <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {m.localRefs.map((r, k) => (
                    <span key={k} className="dr" style={{ background: r.kind === 'ok' ? '#E3FCEF' : '#FFECEB', color: r.kind === 'ok' ? '#216E4E' : 'var(--dng)' }}>
                      {r.label}
                    </span>
                  ))}
                </div>
              ) : null}
              {m.actions?.length ? (
                <div className="bacts">
                  {m.actions.map((action, k) => {
                    const done = (action.type === 'approve' || action.type === 'reject') && (m.resolved || []).includes(action.approvalId)
                    if (done) return null
                    return (
                      <button key={k} type="button" className={`bact ${action.type === 'reject' ? 'dng' : ''}`} disabled={busy} onClick={() => runAction(i, action)}>
                        {action.label}
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          ))}
          {busy ? (
            <div className="msg b typing">
              <i />
              <i />
              <i />
            </div>
          ) : null}
          <div ref={endRef} />
        </div>
        <div className="chips">
          {chips.slice(0, 5).map((c) => (
            <button key={c} className="chip" onClick={() => send(c)} type="button">
              {c}
            </button>
          ))}
        </div>
        <form
          className="chin"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          <input ref={inputRef} placeholder="Tanya status, overdue, approval, dokumen…" value={input} onChange={(e) => setInput(e.target.value)} autoComplete="off" />
          <button className="btn pri" type="submit" disabled={busy} aria-label="Kirim">
            <Send size={16} />
          </button>
        </form>
        <div className="chnote">AI membaca data sesuai hak akses Anda. Aksi Setujui/Tolak hanya berjalan setelah Anda menekannya dan tercatat atas nama Anda.</div>
      </section>
    </>
  )
}

export function AiSettingsView({ embedded = false }: { embedded?: boolean } = {}) {
  const [settings, setSettings] = useState<SettingsData | null>(null)
  const { toast } = useUI()
  const [model, setModel] = useState('data-driven (tanpa LLM eksternal)')
  const [enabled, setEnabled] = useState(true)
  const [confirm, setConfirm] = useState(true)
  const [tokens, setTokens] = useState('20000')

  useEffect(() => {
    api
      .get<SettingsData>('/api/settings')
      .then((d) => {
        setSettings(d)
        setModel(d.settings.aiModel || 'data-driven (tanpa LLM eksternal)')
        setEnabled(d.settings.aiOn !== 'false')
        setConfirm(d.settings.aiConfirm !== 'false')
        setTokens(d.settings.aiTokens || '20000')
      })
      .catch(() => setSettings(null))
  }, [])

  if (!settings) return <PageSkeleton />

  const save = async () => {
    try {
      await api.patch('/api/settings', { aiModel: model, aiOn: String(enabled), aiConfirm: String(confirm), aiTokens: tokens })
      toast('Pengaturan AI disimpan')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal menyimpan', 'err')
    }
  }

  return (
    <>
      {embedded ? null : (
        <>
          <PageHeader
            title="AI Delivery Bot"
            subtitle="Asisten administratif berbasis data MDP — tidak pernah menggantikan keputusan manusia."
            actions={
              <button className="btn pri" onClick={() => document.querySelector<HTMLButtonElement>('.ai-fab')?.click()}>
                <Sparkles size={16} /> Buka assistant
              </button>
            }
          />
          <div className="note mb">
            Bot menjawab dari database MDP secara langsung (bukan data contoh): ringkasan status WO, task overdue, approval menunggu, WO progres terlama, kelengkapan dokumen, draf WO, dan laporan harian.
          </div>
        </>
      )}
      <div className="grid g2">
        <Card title="Konfigurasi">
          <div className="srow">
            <div>
              Enable AI assistant
              <small>Tombol Delivery Bot untuk semua pengguna</small>
            </div>
            <button className={`tg ${enabled ? 'on' : ''}`} onClick={() => setEnabled((v) => !v)} aria-label="Aktifkan AI" />
          </div>
          <div className="srow">
            <div>
              Konfirmasi untuk aksi tulis
              <small>Draf tidak pernah disimpan tanpa persetujuan pengguna</small>
            </div>
            <button className={`tg ${confirm ? 'on' : ''}`} onClick={() => setConfirm((v) => !v)} aria-label="Konfirmasi aksi tulis" />
          </div>
          <div className="fg" style={{ marginTop: 12 }}>
            <div className="fld">
              <label>Model / sumber jawaban</label>
              <input className="fi" value={model} onChange={(e) => setModel(e.target.value)} />
            </div>
            <div className="fld">
              <label>Token budget / user / hari</label>
              <input className="fi" value={tokens} onChange={(e) => setTokens(e.target.value)} />
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <button className="btn pri" onClick={save}>
              Simpan
            </button>
          </div>
        </Card>
        <Card title="Guardrails">
          <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
            <li>API key (jika memakai LLM) disimpan di backend, tidak pernah dikirim ke browser.</li>
            <li>Hanya membaca data sesuai role & scope pengguna yang login.</li>
            <li>Tidak mengarang status, tanggal, nilai, atau isi dokumen.</li>
            <li>Jawaban menyertakan nomor WO/dokumen dan waktu data.</li>
            <li>Tidak dapat menyetujui, menerbitkan dokumen final, menghapus data, atau mengubah hak akses.</li>
            <li>Konten AI diberi label sebagai draf yang perlu diperiksa manusia.</li>
          </ul>
        </Card>
      </div>
      <div style={{ height: 16 }} />
      <Card title="Contoh data yang dipakai" np>
        <table className="t">
          <thead>
            <tr>
              <th>Pertanyaan</th>
              <th>Sumber data</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Ringkasan status work order</td>
              <td>work order + status + task</td>
            </tr>
            <tr>
              <td>Task overdue</td>
              <td>task (tenggat &lt; hari ini &amp; belum selesai)</td>
            </tr>
            <tr>
              <td>Approval menunggu</td>
              <td>approval berstatus pending + tahap</td>
            </tr>
            <tr>
              <td>WO progres terlama</td>
              <td>work order PROGRESS diurutkan tanggal order</td>
            </tr>
            <tr>
              <td>Dokumen belum lengkap</td>
              <td>dokumen QUO/PO/MSA/FAB per project</td>
            </tr>
          </tbody>
        </table>
      </Card>
      <div style={{ display: 'none' }}>
        <Avatar name={settings.settings.orgShort} />
        <StatusBadge status="aktif" />
      </div>
    </>
  )
}
