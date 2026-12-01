import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { createSessionToken, SESSION_COOKIE } from '@/lib/session'
import { HttpError, handle } from '@/lib/api'
import { loginSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

const MAX_ATTEMPTS = 5
const WINDOW_MS = 10 * 60 * 1000
const attempts = new Map<string, { count: number; first: number }>()

function rateLimit(key: string) {
  const now = Date.now()
  const entry = attempts.get(key)
  if (!entry || now - entry.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: now })
    return
  }
  entry.count += 1
  if (entry.count > MAX_ATTEMPTS) throw new HttpError(429, 'Terlalu banyak percobaan masuk. Coba lagi dalam 10 menit.')
}

export function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const ip = request.headers.get('x-forwarded-for') || 'local'
    rateLimit(ip)
    const body = await request.json().catch(() => ({}))
    const parsed = loginSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data login tidak valid', zodErrors(parsed.error))
    const { email, password } = parsed.data
    const user = await prisma.user.findUnique({ where: { email }, include: { branch: true } })
    if (!user || !user.active || !(await bcrypt.compare(password, user.password))) {
      throw new HttpError(401, 'Email atau password salah')
    }
    attempts.delete(ip)
    const { token, maxAge } = await createSessionToken(user.id)
    const cookie = `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`
    return NextResponse.json(
      { user: { id: user.id, name: user.name, email: user.email, role: user.role, branchId: user.branchId, branchName: user.branch?.city || null } },
      { headers: { 'Set-Cookie': cookie } },
    )
  })
}
