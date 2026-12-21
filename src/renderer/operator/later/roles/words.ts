import type { Role } from '../../../../shared/later/roles-rules'

/** The words key for a role's name. */
export function roleWord(r: Role): 'roles.role.admin' | 'roles.role.planner' | 'roles.role.operator' {
  return r === 'admin' ? 'roles.role.admin' : r === 'planner' ? 'roles.role.planner' : 'roles.role.operator'
}
