import type { Role } from '@approveit/shared';

export const NAV_ITEMS: { to: string; label: string; roles: Role[] }[] = [
  { to: '/dashboard', label: 'Dashboard', roles: ['EMPLOYEE', 'MANAGER', 'HR', 'ADMIN'] },
  { to: '/requests', label: 'My Requests', roles: ['EMPLOYEE', 'MANAGER', 'HR'] },
  { to: '/inbox', label: 'Inbox', roles: ['MANAGER', 'HR'] },
  { to: '/delegations', label: 'Delegations', roles: ['MANAGER', 'HR'] },
  { to: '/all-requests', label: 'All Requests', roles: ['HR', 'ADMIN'] },
  { to: '/audit', label: 'Audit', roles: ['HR', 'ADMIN'] },
  { to: '/admin/workflows', label: 'Workflows', roles: ['ADMIN'] },
  { to: '/admin/users', label: 'Users', roles: ['ADMIN'] },
  { to: '/admin/manager-requests', label: 'Manager Requests', roles: ['ADMIN'] },
];
