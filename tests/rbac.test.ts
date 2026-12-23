import { describe, expect, it } from 'vitest';
import { hasPermission } from '@/lib/rbac/permissions';

describe('rbac', () => {
  it('denies dealer buyer from quote writes', () => {
    expect(hasPermission('DEALER_BUYER', 'quotes.write')).toBe(false);
  });
});

describe('dealer owner can use every button on the home page', () => {
  it.each(['customers.write', 'customers.read', 'analytics.read', 'notifications.write', 'roles.manage', 'sales.write', 'crm.write'])('%s', (permission) => {
    expect(hasPermission('DEALER_OWNER', permission)).toBe(true);
  });
  it('keeps buyers out of roles and billing', () => {
    expect(hasPermission('DEALER_BUYER', 'roles.manage')).toBe(false);
    expect(hasPermission('DEALER_BUYER', 'billing.read')).toBe(false);
  });
});
