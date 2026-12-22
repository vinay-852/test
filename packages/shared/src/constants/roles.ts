export const ROLES = ['EMPLOYEE', 'MANAGER', 'HR', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const APPROVER_ROLES = ['MANAGER', 'HR'] as const satisfies readonly Role[];
export const REQUESTER_ROLES = ['EMPLOYEE', 'MANAGER', 'HR'] as const satisfies readonly Role[];
