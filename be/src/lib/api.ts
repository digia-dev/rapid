import { NextResponse } from 'next/server'
import { prisma } from './db'
import { getSession, type SessionUser } from './session'
import type { Role } from './permissions'
import { can } from './permissions'

export type ApiContext = { user: SessionUser }

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init)
}

export function badRequest(message: string, details?: Record<string, string>) {
  return NextResponse.json({ error: message, details: details || null }, { status: 400 })
}

export function notFound(message = 'Data tidak ditemukan') {
  return NextResponse.json({ error: message }, { status: 404 })
}

export async function requireUser(request?: Request): Promise<SessionUser> {
  let token: string | undefined
  const auth = request?.headers.get('authorization')
  if (auth?.startsWith('Bearer ')) token = auth.slice(7)
  if (!token) {
    const cookie = request?.headers.get('cookie') || ''
    token = /(?:^|;\s*)mdp_session=([^;]+)/.exec(cookie)?.[1]
  }
  const user = await getSession(token)
  if (!user) throw new HttpError(401, 'Sesi berakhir, silakan masuk kembali')
  return user
}

export class HttpError extends Error {
  status: number
  details?: Record<string, string>
  constructor(status: number, message: string, details?: Record<string, string>) {
    super(message)
    this.status = status
    this.details = details
  }
}

export function requirePermission(user: SessionUser, module: string, action: string) {
  if (!can(user.role as Role, module, action)) throw new HttpError(403, `Anda tidak memiliki izin ${action} pada modul ${module}`)
}

export async function handle<T>(fn: () => Promise<T>): Promise<Response> {
  try {
    const data = await fn()
    // Route handlers may return a full NextResponse (e.g. login sets the session cookie).
    if (data instanceof Response) return data
    return NextResponse.json(data ?? { ok: true })
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ error: error.message, details: error.details || null }, { status: error.status })
    }
    console.error(error)
    return NextResponse.json({ error: 'Terjadi kesalahan pada server' }, { status: 500 })
  }
}

export function searchParams(url: string) {
  return new URL(url, 'http://localhost').searchParams
}

export { prisma }
