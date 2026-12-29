import { expect, test, type Page } from '@playwright/test';
import { fixtureApi } from './wave-0-fixtures';

async function fixtureOrders(page: Page) {
  await fixtureApi(page, 'SUPER_ADMIN');
  const order = {
    id: '1001', orderCode: 'LC-1001', status: 'PENDING', paymentMethod: 'COD',
    paymentStatus: 'PENDING', totalAmount: 490000, createdAt: '2026-12-16T09:00:00Z',
    shipmentCreationEligible: false,
  };
  const completed = { ...order, id: '1002', orderCode: 'LC-1002', status: 'COMPLETED' };
  let canWrite = true;
  let cancellation: object | null = null;
  const calls: string[] = [];
  const cancellationBodies: unknown[] = [];

  await page.route('**/api/v1/admin/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const path = url.pathname.replace('/api/v1', '');
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === '/admin/permissions/me') {
      return reply({
        active: true, permissions: [
          { code: 'order.read', allowed: true },
          { code: 'order.write', allowed: canWrite },
          { code: 'order.write.restricted', allowed: true },
          { code: 'shipment.write', allowed: true },
          { code: 'shipment.read', allowed: true },
          { code: 'payment.read', allowed: true },
        ],
      });
    }
    if (!path.startsWith('/admin/orders')) return route.fallback();
    calls.push(`${method} ${path}`);
    if (path === '/admin/orders') {
      return reply({ items: [order, completed], page: 0, size: 20, totalItems: 2, totalPages: 1 });
    }
    if (path === '/admin/orders/1001') return reply(order);
    if (path === '/admin/orders/1001/cancellation') return reply(cancellation);
    if (path === '/admin/orders/1001/confirm' && method === 'POST') {
      order.status = 'CONFIRMED';
      order.shipmentCreationEligible = true;
      return reply(order);
    }
    if (path === '/admin/orders/1001/cancel' && method === 'POST') {
      cancellationBodies.push(route.request().postDataJSON());
      order.status = 'CANCELLED';
      order.shipmentCreationEligible = false;
      cancellation = {
        id: 'cancellation-fixture', orderId: order.id, orderCode: order.orderCode,
        idempotencyKey: 'cancellation-1001', status: 'CONFIRMED', orderStatus: order.status,
      };
      return reply(cancellation);
    }
    return route.fallback();
  });

  return { calls, cancellationBodies, revokeWrite: () => { canWrite = false; } };
}

test('confirms and cancels through the same order update dialog', async ({ page }) => {
  const { calls, cancellationBodies } = await fixtureOrders(page);
  await page.goto('/orders');
  const code = page.getByRole('link', { name: '#LC-1001' });
  const trigger = page.getByRole('button', { name: 'Thao tác đơn LC-1001' });
  const menu = page.getByRole('menu', { name: 'Thao tác đơn LC-1001' });

  await expect(code).toHaveAttribute('href', '/orders/1001');
  await trigger.press('Enter');
  await expect(menu.getByRole('menuitem', { name: 'Xem chi tiết' })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: 'Xem chi tiết' })).toHaveAttribute('href', '/orders/1001');
  await expect(menu.getByRole('menuitem', { name: 'Tạo vận đơn' })).toHaveCount(0);
  expect(calls).toEqual(['GET /admin/orders']);
  await expect(menu.getByRole('menuitem')).toHaveText(['Xem chi tiết', 'Cập nhật đơn', 'Sao chép mã đơn']);
  await menu.getByRole('menuitem', { name: 'Cập nhật đơn' }).click();

  const update = page.getByRole('dialog', { name: 'Cập nhật đơn', exact: true });
  const requestCancellation = update.getByRole('button', { name: 'Yêu cầu hủy đơn' });
  await expect(requestCancellation).toBeEnabled();
  await update.getByRole('button', { name: 'Xác nhận đơn', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Xác nhận đơn hàng?' });
  await confirmation.getByRole('button', { name: 'Xác nhận đơn', exact: true }).click();
  await expect(update.getByRole('button', { name: 'Bắt đầu xử lý' })).toBeVisible();
  await update.getByRole('button', { name: 'Đóng' }).click();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL('/orders');

  await trigger.click();
  await expect(menu.getByRole('menuitem', { name: 'Tạo vận đơn' }))
    .toHaveAttribute('href', '/shipments/new?orderId=1001');
  await menu.getByRole('menuitem', { name: 'Cập nhật đơn' }).click();
  await requestCancellation.click();
  const reasonDialog = page.getByRole('dialog', { name: 'Yêu cầu hủy đơn' });
  const submit = reasonDialog.getByRole('button', { name: 'Gửi yêu cầu hủy' });
  await expect(submit).toBeDisabled();
  await reasonDialog.getByLabel('Lý do hủy').fill('Khách yêu cầu hủy đơn');
  await submit.click();
  await expect(update.getByText('Đã xác nhận hủy', { exact: true })).toBeVisible();
  expect(cancellationBodies).toEqual([{ reason: 'Khách yêu cầu hủy đơn' }]);
  expect(calls.filter((call) => call.startsWith('POST'))).toEqual([
    'POST /admin/orders/1001/confirm', 'POST /admin/orders/1001/cancel',
  ]);
  await update.getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('button', { name: 'Thao tác đơn LC-1002' }).click();
  const closedMenu = page.getByRole('menu', { name: 'Thao tác đơn LC-1002' });
  await expect(closedMenu.getByRole('menuitem')).toHaveText(['Xem chi tiết', 'Sao chép mã đơn']);
});

test('does not submit an update when the order grant is revoked during review', async ({ page }) => {
  const { calls, revokeWrite } = await fixtureOrders(page);
  await page.goto('/orders');
  const trigger = page.getByRole('button', { name: 'Thao tác đơn LC-1001' });
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Cập nhật đơn' }).click();
  const status = page.getByRole('dialog', { name: 'Cập nhật đơn', exact: true });
  await status.getByRole('button', { name: 'Xác nhận đơn', exact: true }).click();
  revokeWrite();
  await page.getByRole('dialog', { name: 'Xác nhận đơn hàng?' })
    .getByRole('button', { name: 'Xác nhận đơn', exact: true }).click();
  await expect(status.getByRole('alert')).toHaveText('Không còn quyền thực hiện thao tác này hoặc chưa xác minh được quyền.');
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false);
  await status.getByRole('button', { name: 'Đóng' }).click();
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Cập nhật đơn' }).click();
  await expect(status.getByRole('button', { name: 'Yêu cầu hủy đơn' })).toBeEnabled();
  await expect(status.getByRole('button', { name: 'Xác nhận đơn', exact: true })).toHaveCount(0);
});

test('separates related navigation from evenly sized order actions on desktop and mobile', async ({ page }) => {
  await fixtureOrders(page);
  await page.goto('/orders/1001');

  const actions = page.getByRole('region', { name: 'Xử lý đơn hàng' });
  const related = page.getByRole('navigation', { name: 'Liên quan đến đơn' });
  const confirm = actions.getByRole('button', { name: 'Xác nhận đơn', exact: true });
  const cancel = actions.getByRole('button', { name: 'Yêu cầu hủy đơn' });

  await expect(confirm).toBeEnabled();
  await expect(cancel).toBeEnabled();
  await expect(actions.getByRole('link')).toHaveCount(0);
  await expect(related.getByRole('button')).toHaveCount(0);
  await expect(related.getByRole('link', { name: 'Xem vận đơn' })).toHaveAttribute('href', '/shipments?orderId=1001');
  await expect(related.getByRole('link', { name: 'Xem thanh toán' })).toHaveAttribute('href', '/payments?orderCode=LC-1001');

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const [confirmBox, cancelBox] = await Promise.all([confirm.boundingBox(), cancel.boundingBox()]);
    expect(cancelBox).toMatchObject({ width: confirmBox?.width, height: confirmBox?.height });
  }
});

test('keeps the actions column compact and pinned when the order table scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await fixtureOrders(page);
  await page.goto('/orders');

  const table = page.getByRole('region', { name: 'Bảng đơn hàng, có thể cuộn ngang' });
  const header = table.getByRole('columnheader', { name: 'Thao tác', exact: true });
  const trigger = table.getByRole('button', { name: 'Thao tác đơn LC-1001' });
  await expect(trigger).toBeVisible();

  for (const width of [1920, 1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => (await header.boundingBox())?.width).toBeCloseTo(64, 0);
    await expect(trigger).toBeInViewport();
  }

  const initialX = (await trigger.boundingBox())?.x;
  const scrollLeft = await table.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  });
  expect(scrollLeft).toBeGreaterThan(0);
  await expect.poll(async () => (await trigger.boundingBox())?.x).toBe(initialX);

  await trigger.click();
  await expect(page.getByRole('menu', { name: 'Thao tác đơn LC-1001' })).toBeInViewport();
});
