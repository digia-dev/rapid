import { NextResponse } from 'next/server'
import { SESSION_COOKIE } from '@/lib/session'
import { handle } from '@/lib/api'

export const dynamic = 'force-dynamic'

export async function POST() {
  return handle(async () => {
    return NextResponse.json({ ok: true }, { headers: { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` } })
  })
}
