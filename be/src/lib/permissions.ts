export const MODULES = [
  'Dashboard',
  'Project',
  'Task',
  'Survey',
  'Work Order',
  'Documents',
  'Customers',
  'Assets',
  'Reports',
  'Settings',
] as const

export const ACTIONS = ['read', 'create', 'update', 'delete', 'submit', 'approve', 'export', 'generate'] as const

export type Role = 'Admin' | 'Director' | 'Manager' | 'Staff'
export type Module = (typeof MODULES)[number]
export type Action = (typeof ACTIONS)[number]
export type PermissionMatrix = Record<Module, Record<Action, boolean>>

const all = (actions: Action[]): Record<Action, boolean> =>
  Object.fromEntries(ACTIONS.map((a) => [a, actions.includes(a)])) as Record<Action, boolean>

/** Default permissions per role — mirrors the "Permissions & Data Scope" screen. */
export const DEFAULT_PERMISSIONS: Record<Role, PermissionMatrix> = {
  Admin: Object.fromEntries(MODULES.map((m) => [m, all([...ACTIONS])])) as PermissionMatrix,
  Director: Object.fromEntries(
    MODULES.map((m) => [m, all(m === 'Documents' ? ['read', 'approve', 'export', 'delete'] : ['read', 'approve', 'export'])]),
  ) as PermissionMatrix,
  Manager: Object.fromEntries(
    MODULES.map((m) => [
      m,
      all(m === 'Documents' ? ['read', 'create', 'update', 'delete', 'submit', 'approve', 'export', 'generate'] : ['read', 'create', 'update', 'submit', 'approve', 'export', 'generate']),
    ]),
  ) as PermissionMatrix,
  Staff: Object.fromEntries(
    MODULES.map((m) => [m, all(['read', 'create', 'update', 'submit', 'export'])]),
  ) as PermissionMatrix,
}

export const DATA_SCOPE: Record<Role, 'Global' | 'Branch' | 'Private'> = {
  Admin: 'Global',
  Director: 'Global',
  Manager: 'Branch',
  Staff: 'Private',
}

export function isRole(value: string): value is Role {
  return (['Admin', 'Director', 'Manager', 'Staff'] as string[]).includes(value)
}

export function can(role: Role, module: string, action: string): boolean {
  const matrix = DEFAULT_PERMISSIONS[role]
  if (!matrix) return false
  const row = matrix[module as Module]
  if (!row) return role === 'Admin'
  return Boolean(row[action as Action])
}

/** Typical status transitions for a work order */
export const WORK_ORDER_TRANSITIONS: Record<string, string[]> = {
  draft: ['progress', 'done'],
  progress: ['done', 'menunggu_approval'],
  menunggu_approval: ['progress', 'done', 'revisi'],
  revisi: ['progress', 'draft'],
  done: [],
}

export function nextStatuses(current: string): string[] {
  return WORK_ORDER_TRANSITIONS[current] || []
}

export function canMoveWorkOrder(role: Role, from: string, to: string): boolean {
  if (!nextStatuses(from).includes(to)) return false
  if (to === 'done') return can(role, 'Work Order', 'update') || can(role, 'Work Order', 'approve')
  return can(role, 'Work Order', 'update')
}

export const ASSIGNABLE_ROLES: Role[] = ['Admin', 'Manager', 'Director', 'Staff']

export function canAssign(role: Role): boolean {
  return role === 'Admin' || role === 'Manager' || role === 'Director'
}
