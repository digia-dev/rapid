import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { cookies } from 'next/headers'
import './globals.css'
import { AuthProvider } from '@/lib/auth'
import { UIProvider } from '@/lib/ui'
import type { User } from '@/lib/auth'

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'MDP — Management Data Project · Rapid Network',
  description: 'MDP (Management Data Project) — PT Media Cepat Indonesia (Rapid Network). Kelola project, work order, survey, task divisi, dokumen, dan approval layanan.',
}

async function fetchSession(): Promise<User | null> {
  const cookieStore = await cookies()
  const cookie = cookieStore.toString()
  if (!cookie) return null
  const base = process.env.API_URL || 'http://localhost:4000'
  try {
    const response = await fetch(`${base}/api/auth/me`, { headers: { cookie }, cache: 'no-store' })
    if (!response.ok) return null
    const data = (await response.json()) as { user: User }
    return data.user
  } catch {
    return null
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await fetchSession()
  return (
    <html lang="id" className={inter.variable}>
      <body style={{ fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif' }}>
        <AuthProvider initialUser={user}>
          <UIProvider>{children}</UIProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
