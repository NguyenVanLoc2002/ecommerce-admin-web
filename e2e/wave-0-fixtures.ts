import type { Page } from '@playwright/test';

type Profile = 'ADMIN' | 'SUPER_ADMIN' | 'STAFF';

const row = {
  id: '1',
  name: 'LOCEN Studio',
  slug: 'locen-studio',
  logoUrl: null,
  description: null,
  sortOrder: 1,
  status: 'ACTIVE',
  createdAt: '2026-12-16T18:30:00.123456',
  deleted: false,
};

const order = {
  id: '1001',
  orderCode: 'LC-1001',
  customerName: 'Khách thử nghiệm',
  customerEmail: 'test@example.test',
  status: 'PENDING',
  paymentStatus: 'PAID',
  totalAmount: 490000,
  createdAt: '2026-12-16T09:00:00Z',
};

function paginated(items: unknown[]) {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: 1, hasNext: false, hasPrevious: false };
}

export async function fixtureApi(page: Page, profile: Profile = 'ADMIN', restored = true, catalogWrite = true, omitRefreshProfile = false) {
  let loggedIn = restored;
  let expire = false;
  const requests: string[] = [];
  const accessToken = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ roles: [profile], sub: 'review@example.test' })).toString('base64url')}.fixture`;
  const session = {
    accessToken,
    user: { id: '1', email: 'review@example.test', firstName: 'Minh', lastName: 'Anh', roles: [profile] },
  };

  await page.route('**/api/v1/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const endpoint = pathname.replace('/api/v1', '');
    const method = route.request().method();
    requests.push(`${method} ${endpoint}`);

    const respond = (data: unknown) => route.fulfill({ json: { success: true, data } });
    function reject(status: number, code: string) {
      return route.fulfill({ status, json: { success: false, code, message: code, path: pathname, timestamp: order.createdAt } });
    }
    if (endpoint === '/auth/login') {
      loggedIn = true;
      return respond(session);
    }
    if (endpoint === '/auth/logout') {
      loggedIn = false;
      return respond(null);
    }
    if (endpoint === '/auth/refresh-token') {
      return loggedIn && !expire
        ? respond(omitRefreshProfile ? { accessToken } : session)
        : reject(401, 'UNAUTHORIZED');
    }
    if (expire) return reject(401, 'UNAUTHORIZED');

    if (endpoint.endsWith('/reservation-warehouses')) {
      return profile === 'STAFF' ? reject(403, 'FORBIDDEN') : respond({ global: true, warehouseIds: [] });
    }
    if (endpoint === '/admin/permissions/me') {
      return respond({ active: true, permissions: ['brand.write', 'category.write'].map((code) => ({ code, allowed: catalogWrite })) });
    }
    if (endpoint === '/admin/products') {
      return respond(paginated([{ id: '1001', name: 'Áo khoác An', slug: 'ao-khoac-an', status: 'PUBLISHED', featured: false, createdAt: order.createdAt }]));
    }
    if (endpoint === '/admin/brands') return respond(paginated([row]));
    if (endpoint === '/admin/orders') return respond(paginated([order]));
    if (endpoint === '/admin/payments') return respond(paginated([{ id: '1001', amount: order.totalAmount }]));
    return respond(paginated([]));
  });

  return { requests, expire: () => { expire = true; } };
}
