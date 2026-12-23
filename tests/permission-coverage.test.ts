import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { rolePermissions } from '@/lib/rbac/permissions';

// A permission a route asks for but no dealer role holds locks everyone out of that feature.
it('grants the owner every permission the API asks for', () => {
  const files = readdirSync(path.resolve(__dirname, '../app/api'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('route.ts'));
  const asked = new Set(files.flatMap((f) => [...readFileSync(path.resolve(__dirname, '../app/api', f), 'utf8').matchAll(/requireRoutePermission\('([^']+)'\)/g)].map((m) => m[1])));
  expect(asked.size).toBeGreaterThan(10);
  expect([...asked].filter((p) => !rolePermissions.DEALER_OWNER.includes(p))).toEqual([]);
});
