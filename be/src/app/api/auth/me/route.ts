import { handle, requireUser } from '@/lib/api'
import { DEFAULT_PERMISSIONS, DATA_SCOPE, type Role } from '@/lib/permissions'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    const branch = user.branchId ? await prisma.branch.findUnique({ where: { id: user.branchId } }) : null
    const unread = await prisma.approval.count({ where: { status: 'pending' } })
    return {
      user: { ...user, branchName: branch?.city || null },
      permissions: DEFAULT_PERMISSIONS[user.role as Role],
      scope: DATA_SCOPE[user.role as Role],
      pendingApprovals: unread,
    }
  })
}
