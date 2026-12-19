export type Role = 'owner' | 'manager' | 'staff' | 'tenant'
export type Grant = { user: string, role: Exclude<Role,'owner'>, person: string }

const operations: Record<Role, readonly string[]> = {
 owner: ['room','tenant','move','checkout','pay','issue','advance','deposit','refund','expense','property','grant','revoke','newProperty','requestPlan'],
 manager: ['room','tenant','move','checkout','pay','issue','advance','deposit','refund','expense'],
 staff: ['advance'],
 tenant: ['issue']
}

export function permitted(role: Role, action: string, person?: string, assigned?: string): boolean {
 return Object.hasOwn(operations,role) && operations[role].includes(action) &&
  (role !== 'tenant' || (!!assigned && assigned === person))
}
