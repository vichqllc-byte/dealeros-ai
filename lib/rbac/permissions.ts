import type { AppRole } from '@/lib/auth/session';

export const rolePermissions: Record<AppRole, string[]> = {
  DEALER_OWNER: [
    'vehicles.read', 'vehicles.write', 'vin.write', 'audit.read', 'crm.read', 'crm.write', 'deals.read', 'deals.write', 'sales.read', 'sales.write', 'dms.manage',
    'customers.read', 'customers.write', 'analytics.read', 'notifications.read', 'notifications.write',
    'marketplace.write', 'integrations.read', 'roles.manage',
    'billing.read', 'billing.write', 'team.read', 'team.write'
  ],
  DEALER_BUYER: ['vehicles.read', 'vehicles.write', 'vin.write', 'crm.read', 'crm.write', 'deals.read', 'deals.write', 'team.read',
    'customers.read', 'customers.write', 'analytics.read', 'notifications.read', 'notifications.write', 'marketplace.write', 'integrations.read'],
  VENDOR_MANAGER: ['quotes.read', 'quotes.write'],
  ADMIN: ['*']
};

export function hasPermission(role: AppRole, permission: string) {
  const permissions = rolePermissions[role];
  return permissions.includes('*') || permissions.includes(permission);
}
