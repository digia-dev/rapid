'use client'

import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useUI } from '@/lib/ui'
import { Card, PageHeader, PageSkeleton, Tabs } from '@/components/atoms'
import { AiSettingsView } from '@/components/ai-bot'
import { SheetsIntegrationCard } from '@/components/sheets-integration'
import { NotificationsCard } from '@/components/notifications-card'
import type { SettingsData } from '@/lib/types'
import { ACTIONS, DEFAULT_PERMISSIONS, MODULES, titleCase } from '@/lib/format'

const ROLE_TABS = ['Director', 'Manager', 'Staff', 'Admin']
/** Matriks izin dipakai langsung dari sumber bersama agar tidak menyimpang dari backend. */
const DEFAULT_PERM: Record<string, Record<string, string[]>> = Object.fromEntries(
  (['Admin', 'Director', 'Manager', 'Staff'] as const).map((role) => [
    role,
    Object.fromEntries(MODULES.map((m) => [m, ACTIONS.filter((a) => DEFAULT_PERMISSIONS[role][m][a])])),
  ]),
)

const SETTING_TABS = [
  { key: 'integrasi', label: 'Integrasi' },
  { key: 'users', label: 'Pengguna & Role' },
  { key: 'workflow', label: 'Alur & Nomor' },
  { key: 'org', label: 'Company & Branding' },
]

export function SettingsView({ section }: { section: string }) {
  const [data, setData] = useState<SettingsData | null>(null)
  useEffect(() => {
    api.get<SettingsData>('/api/settings').then(setData).catch(() => setData(null))
  }, [])
  if (!data) return <PageSkeleton />
  return <SettingsSections data={data} section={section} />
}

function SettingsSections({ data, section }: { data: SettingsData; section: string }) {
  const s = data.settings

  return (
    <>
      <PageHeader title="Pengaturan" subtitle="Identitas perusahaan, pengguna, hak akses, dan konfigurasi sistem MDP." />
      <Tabs items={SETTING_TABS} current={section} href={(key) => `/pengaturan/${key}`} />

      {section === 'org' ? (
        <div className="grid g2">
          <Card title="Identitas Perusahaan">
            <dl className="dl">
              <dt>Organisasi</dt>
              <dd>{s.org}</dd>
              <dt>Brand</dt>
              <dd>{s.orgShort}</dd>
              <dt>Tagline</dt>
              <dd>{s.tagline}</dd>
              <dt>Aplikasi</dt>
              <dd>
                {s.appName} — {s.appLongName}
              </dd>
              <dt>Website</dt>
              <dd>
                <a href={s.website} target="_blank" rel="noreferrer">
                  {s.website}
                </a>
              </dd>
              <dt>Email</dt>
              <dd>{s.email}</dd>
              <dt>Telepon</dt>
              <dd>{s.phone}</dd>
              <dt>Social media</dt>
              <dd>{s.social}</dd>
              <dt>Head office</dt>
              <dd>{s.headOffice}</dd>
              <dt>Zona waktu</dt>
              <dd>{s.tz}</dd>
              <dt>Mata uang</dt>
              <dd>{s.cur}</dd>
            </dl>
          </Card>
          <div className="grid" style={{ gap: 16 }}>
            <Card title="Tentang Rapid Network">
              <p style={{ marginTop: 0 }}>{s.profile}</p>
              <div className="note">{s.sla} · {s.support} · {s.brandLine}</div>
            </Card>
            <Card title="Visi">
              <p style={{ marginTop: 0 }}>{s.vision}</p>
              <b style={{ fontSize: 13 }}>Misi</b>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.8 }}>
                {['mission1', 'mission2', 'mission3', 'mission4'].map((k) => (
                  <li key={k}>{s[k]}</li>
                ))}
              </ul>
            </Card>
            <Card title="Izin & Legalitas">
              <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
                {['license1', 'license2', 'license3', 'license4', 'license5', 'license6'].map((k) => (
                  <li key={k}>{s[k]}</li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      ) : null}

      {section === 'org' ? <PermissionsCard /> : null}

      {section === 'workflow' ? (
        <div className="grid g2">
          <Card title="Alur Delivery Rapid Network">
            <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 2 }}>
              <li>Permintaan pelanggan (QUO / PO)</li>
              <li>Project dibentuk per pelanggan + site</li>
              <li>Survey site & persetujuan survey</li>
              <li>Kelengkapan dokumen: QUO, PO, MSA, FAB</li>
              <li>Work order diterbitkan & task per divisi (TEK/KOM/INF/OPS)</li>
              <li>Work order PROGRESS → DONE</li>
              <li>BAST / serah terima</li>
            </ol>
          </Card>
          <Card title="Workflow Approval">
            <table className="t">
              <thead>
                <tr>
                  <th>Objek</th>
                  <th>Tahap</th>
                  <th>Kategori WO</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Work Order</td>
                  <td>Verifikasi Manager → Persetujuan Director</td>
                  <td>TRIAL, BOD, DISMANTLE, ISOLIR</td>
                </tr>
                <tr>
                  <td>Survey</td>
                  <td>Review Manager</td>
                  <td>Semua survey</td>
                </tr>
                <tr>
                  <td>Dokumen</td>
                  <td>Manager Review → Director Approval</td>
                  <td>QUO / PO / MSA / FAB</td>
                </tr>
              </tbody>
            </table>
          </Card>
        </div>
      ) : null}

      {section === 'numbering' ? (
        <Card title="Konfigurasi Nomor">
          <table className="t">
            <thead>
              <tr>
                <th>Jenis</th>
                <th>Format</th>
                <th>Contoh</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Work Order', 'WO/{BR}/{YYYY}/{ROMAN}/{SEQ}', 'WO/3174/2026/XI/0302', 'BR = kode branch/account, ROMAN = bulan romawi, SEQ = urutan'],
                ['Project', 'PRJ-{YYYY}-{SEQ}', 'PRJ-2026-001', 'Otomatis per pembentukan project'],
                ['Survey', 'SRV/{BR}/{YYYY}/{SEQ}', 'SRV/3174/2026/0001', 'Otomatis per survey'],
                ['Dokumen', '{TYPE}/{YYYY}/{MM}/{SEQ}', 'PO/2026/11/0001', 'TYPE = QUO, PO, MSA, FAB, BAST, RPT'],
              ].map((r) => (
                <tr key={r[0]}>
                  <td><b>{r[0]}</b></td>
                  <td><code>{r[1]}</code></td>
                  <td>{r[2]}</td>
                  <td className="mu">{r[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      {section === 'integrasi' ? (
        <>
          <AiSettingsView embedded />
          <div style={{ height: 16 }} />
          <div className="grid g2">
            <SheetsIntegrationCard />
            <NotificationsCard />
          </div>
          <div style={{ height: 16 }} />
          <Card title="Audit & Sistem">
              <dl className="dl">
                <dt>Database</dt>
                <dd>SQLite (Prisma) — data master MDP</dd>
                <dt>Autentikasi</dt>
                <dd>Email + password (bcrypt), sesi cookie HttpOnly 12 jam</dd>
                <dt>Data source</dt>
                <dd>{s.seed}</dd>
                <dt>Retensi log</dt>
                <dd>Selama data project tersimpan</dd>
              </dl>
              <div className="note" style={{ marginTop: 12 }}>
                Setiap perubahan project, work order, task, approval, dan dokumen dicatat pada log aktivitas &amp; audit.
              </div>
            </Card>
        </>
      ) : null}

      {section === 'users' ? (
        <Card title="Pengguna">
          <p className="mu" style={{ marginTop: 0 }}>
            Kelola pengguna pada menu <a href="/pengaturan/users">Pengaturan → Pengguna &amp; Role</a>. Halaman ini menampilkan ringkasan peran.
          </p>
          <div className="grid g4">
            {['Director', 'Manager', 'Staff', 'Admin'].map((r) => (
              <div key={r} className="kpi">
                <div className="top"><span>{r}</span></div>
                <div className="n">{DEFAULT_PERM[r].Dashboard.length}</div>
                <div className="tr">hak aksi dashboard</div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  )
}

export function PermissionsCard() {
  const { toast } = useUI()
  const [role, setRole] = useState('Manager')
  const [perm, setPerm] = useState(DEFAULT_PERM)
  const toggle = (module: string, action: string) => {
    setPerm((p) => {
      const list = p[role][module]
      return {
        ...p,
        [role]: {
          ...p[role],
          [module]: list.includes(action) ? list.filter((a) => a !== action) : [...list, action],
        },
      }
    })
  }
  return (
    <>
      <div className="tabs">
        {ROLE_TABS.map((r) => (
          <button key={r} className={r === role ? 'on' : ''} onClick={() => setRole(r)}>
            {r}
          </button>
        ))}
      </div>
      <div className="grid g12">
        <div className="s8">
          <Card title={`Matriks Modul × Aksi — ${role}`} np>
            <table className="pm">
              <thead>
                <tr>
                  <th>Modul</th>
                  {ACTIONS.map((a) => (
                    <th key={a}>{titleCase(a)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MODULES.map((m) => (
                  <tr key={m}>
                    <td><b>{m}</b></td>
                    {ACTIONS.map((a) => (
                      <td key={a}>
                        <input type="checkbox" checked={perm[role][m].includes(a)} onChange={() => toggle(m, a)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <div className="s4">
          <Card title="Data Scope">
            <div className="srow">
              <div>Director</div>
              <span className="badge b-purple">Global</span>
            </div>
            <div className="srow">
              <div>Admin</div>
              <span className="badge b-purple">Global</span>
            </div>
            <div className="srow">
              <div>Manager</div>
              <span className="badge b-blue">Branch</span>
            </div>
            <div className="srow">
              <div>Staff</div>
              <span className="badge b-gray">Private</span>
            </div>
            <div className="note" style={{ marginTop: 10 }}>
              Scope diterapkan pada setiap permintaan API berdasarkan role pengguna yang login.
            </div>
            <button
              className="btn pri"
              style={{ marginTop: 12 }}
              onClick={() => toast('Matriks pada layar ini adalah referensi role default backend', 'info')}
            >
              <Save size={16} /> Simpan
            </button>
          </Card>
        </div>
      </div>
    </>
  )
}

export function UsersSection() {
  const { user } = useAuth()
  const { toast } = useUI()
  const [data, setData] = useState<{ users: { id: string; name: string; email: string; role: string; active: boolean; branch: string | null; openTasks: number }[]; summary: Record<string, number> } | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    api.get<{ users: { id: string; name: string; email: string; role: string; active: boolean; branch: string | null; openTasks: number }[]; summary: Record<string, number> }>('/api/users').then(setData).catch(() => setData(null))
  }, [tick])
  if (!data) return <PageSkeleton />
  const isAdmin = ['Admin', 'Manager'].includes(user?.role || '')
  const toggle = async (row: { id: string; active: boolean; name: string }) => {
    try {
      await api.patch('/api/users', { id: row.id, active: !row.active })
      toast(row.active ? 'Pengguna dinonaktifkan' : 'Pengguna diaktifkan', 'ok', row.name)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memperbarui pengguna', 'err')
    }
    setTick((n) => n + 1)
  }
  return (
    <Card title="Daftar Pengguna" np>
      <table className="t">
        <thead>
          <tr>
            <th>Nama</th>
            <th>Email</th>
            <th>Role</th>
            <th>Branch</th>
            <th>Task terbuka</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {data.users.map((u) => (
            <tr key={u.id}>
              <td><b>{u.name}</b></td>
              <td className="mu">{u.email}</td>
              <td><span className={`badge b-${u.role === 'Admin' ? 'yellow' : u.role === 'Director' ? 'purple' : u.role === 'Manager' ? 'blue' : 'green'}`}>{u.role}</span></td>
              <td>{u.branch || '—'}</td>
              <td>{u.openTasks}</td>
              <td>
                {isAdmin ? <button className={`tg ${u.active ? 'on' : ''}`} aria-label="Aktif/nonaktif" onClick={() => toggle(u)} /> : u.active ? <span className="badge b-green">Aktif</span> : <span className="badge b-gray">Nonaktif</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
