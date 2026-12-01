'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CircleHelp, Sparkles } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import type { User } from '@/lib/auth'
import { RequestError } from '@/lib/api'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/lib/demo-accounts'
import { homeForRole } from '@/lib/mobile-home'

const REDIRECT_DELAY_MS = 1500

export default function LoginPage() {
  const { login, loading, user } = useAuth()
  const router = useRouter()
  const [email, setEmail] = useState('manager@rapid.net.id')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showDemo, setShowDemo] = useState(false)
  const [signedIn, setSignedIn] = useState<User | null>(null)

  useEffect(() => {
    if (signedIn) return
    if (user) router.replace(homeForRole(user.role))
  }, [user, signedIn, router])

  useEffect(() => {
    if (!signedIn) return
    const timer = setTimeout(() => {
      router.replace(homeForRole(signedIn.role))
      router.refresh()
    }, REDIRECT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [signedIn, router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      setSignedIn(await login(email.trim(), DEMO_PASSWORD, { redirect: false }))
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Gagal masuk, coba lagi')
    }
  }

  const busy = loading || signedIn !== null

  return (
    <main className="jira-board" aria-hidden="false">
      <div className="jira-shell" aria-hidden="true">
        <div className="jira-topbar">
          <span className="jira-skel jira-skel--icon" />
          <span className="jira-skel jira-skel--icon" />
          <span className="jira-skel jira-skel--search" />
          <span className="jira-skel jira-skel--create" />
          <span className="jira-topbar-sp" />
          <span className="jira-skel jira-skel--btn" />
          <span className="jira-skel jira-skel--btn" />
          <span className="jira-skel jira-skel--btn" />
          <span className="jira-skel jira-skel--btn-sm" />
          <span className="jira-skel jira-skel--avatar" />
        </div>
        <div className="jira-columns">
          <aside className="jira-nav">
            {Array.from({ length: 16 }).map((_, i) => (
              <span key={i} className="jira-skel jira-skel--nav" style={i === 9 ? { opacity: 1 } : undefined} />
            ))}
          </aside>
          <div className="jira-content">
            <div className="jira-toolbar">
              <span className="jira-skel jira-skel--filter" />
              <span className="jira-skel jira-skel--avatar-sm" />
              <span className="jira-skel jira-skel--avatar-sm" />
            </div>
            <div className="jira-cards">
              {['backlog', 'queue', 'summary'].map((card) => (
                <div key={card} className="jira-card">
                  <div className="jira-card-head">
                    <span className="jira-skel jira-skel--title" />
                    <span className="jira-skel jira-skel--chip" />
                    <span className="jira-skel jira-skel--chip-sm" />
                  </div>
                  {Array.from({ length: 6 }).map((_, row) => (
                    <div key={row} className="jira-row">
                      <span className="jira-skel jira-skel--check" />
                      <span className="jira-skel jira-skel--line" style={{ width: `${58 + ((row * 17) % 34)}%` }} />
                      <span className="jira-skel jira-skel--badge" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="jira-card-wrap">
        <div className="jira-login">
          <header className="jira-brand">
            {/* plain <img>: local static brand asset, next/image optimization rejects the source size */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="jira-brand-logo" src="/brand/rapid-logo-blue.png" alt="Rapid Network" width={1080} height={514} />
          </header>

          <h1 className="jira-title">{signedIn ? 'Selamat datang kembali' : 'Log in to continue'}</h1>

          <form className="jira-form" onSubmit={submit}>
            <div className="jira-field">
              <label htmlFor="email">
                Email<span className="jira-req">*</span>
              </label>
              <input
                id="email"
                className="jira-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Masukkan email"
                required
                autoComplete="username"
                aria-invalid={error ? true : undefined}
                disabled={busy}
              />
            </div>

            <label className="jira-remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={busy} />
              <span>Ingat saya</span>
              <CircleHelp className="jira-remember-help" size={15} aria-hidden="true" />
            </label>

            {error ? (
              <p className="jira-error" role="alert">
                {error}
              </p>
            ) : null}

            <button className="jira-continue" type="submit" disabled={busy}>
              {signedIn ? 'Mengarahkan…' : loading ? 'Memproses…' : 'Continue'}
            </button>
          </form>

          <div className="jira-demo">
            <button type="button" className="jira-demo-toggle" onClick={() => setShowDemo((v) => !v)} aria-expanded={showDemo} aria-controls="demo-accounts">
              <Sparkles size={13} aria-hidden="true" />
              Akun demo · password {DEMO_PASSWORD}
            </button>
            {showDemo ? (
              <div className="loginroles" id="demo-accounts">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => {
                      setEmail(account.email)
                      setShowDemo(false)
                    }}
                  >
                    <span>
                      <b>{account.role}</b>
                      <small>{account.email}</small>
                    </span>
                    <small>{account.desc}</small>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <p className="jira-help">
            Tidak bisa masuk? · <a href="mailto:support@rapid.net.id">Hubungi admin</a>
          </p>

          <hr className="jira-hr" />

          <footer className="jira-footer">
            <span className="jira-footer-mark" aria-hidden="true">▲</span>
            <b>RAPID NETWORK</b>
            <span>One akun untuk seluruh layanan Rapid Network.</span>
            <span>
              <a href="https://rapid.net.id" target="_blank" rel="noreferrer">rapid.net.id</a> · <a href="mailto:support@rapid.net.id">Kebijakan Privasi</a>
            </span>
          </footer>
        </div>
      </section>
    </main>
  )
}
