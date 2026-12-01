import { prisma } from './db'

export type SessionUser = {
  id: string
  name: string
  email: string
  role: string
  branchId: string | null
  branchName?: string | null
}

const SESSION_COOKIE = 'mdp_session'
export { SESSION_COOKIE }

/** Stateless signed session: `<userId>.<expiresAt>.<hmac>`. */
async function hmac(payload: string): Promise<string> {
  const secret = process.env.SESSION_SECRET || 'mdp-rapid-network-dev-secret'
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  return Buffer.from(signature).toString('base64url')
}

export async function createSessionToken(userId: string): Promise<{ token: string; maxAge: number }> {
  const maxAge = 60 * 60 * 12
  const payload = `${userId}.${Date.now() + maxAge * 1000}`
  return { token: `${payload}.${await hmac(payload)}`, maxAge }
}

export async function getSession(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [userId, expires, signature] = parts
  if (Number(expires) < Date.now()) return null
  if ((await hmac(`${userId}.${expires}`)) !== signature) return null
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { branch: true } })
  if (!user || !user.active) return null
  return { id: user.id, name: user.name, email: user.email, role: user.role, branchId: user.branchId, branchName: user.branch?.city || null }
}
