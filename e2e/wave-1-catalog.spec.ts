import { expect, test, type Page } from '@playwright/test';
import { fixtureApi } from './wave-0-fixtures';

const product = {
  id: '94000003-0000-4000-8000-000000000001',
  name: 'Áo khoác An',
  slug: 'ao-khoac-an-thu-nghiem',
  status: 'PUBLISHED',
  createdAt: '2026-12-16T10:00:00Z',
};

async function openMediaEditor(page: Page) {
  await fixtureApi(page);
  await page.route(`**/api/v1/admin/products/${product.id}`, (route) =>
    route.fulfill({ json: { success: true, data: product } }),
  );
  await page.goto(`/products/${product.id}`);
  await page.getByRole('button', { name: 'Chỉnh sửa sản phẩm' }).click();
  const breadcrumb = page.getByRole('navigation', { name: 'Đường dẫn' });
  await expect(breadcrumb.getByRole('link', { name: product.name })).toBeAttached();
  await expect(breadcrumb).not.toContainText('Đang tải…');
  await page.getByRole('button', { name: 'Thêm hình ảnh hoặc video' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Thêm hình ảnh hoặc video' });
  await dialog.getByRole('button', { name: 'Tải ảnh lên' }).click();
  await dialog.getByLabel('Tệp ảnh').setInputFiles({
    name: 'fixture.png',
    mimeType: 'image/png',
    buffer: Buffer.from('fixture'),
  });
  return dialog;
}

async function routeUploadIntent(page: Page) {
  const storageKey = 'fixtures/review.png';
  const uploadUrl = 'https://signed.example.test/test-upload';
  await page.route('**/api/v1/admin/catalog-uploads', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          assetId: 'review',
          storageKey,
          uploadUrl,
          requiredContentType: 'image/png',
        },
      },
    }),
  );
  return { uploadUrl, storageKey };
}

test('pending media upload locks close controls and navigating back prevents creating a record', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const dialog = await openMediaEditor(page);
  const { uploadUrl } = await routeUploadIntent(page);
  let release: () => void = () => undefined;
  const blockedUpload = new Promise<void>((resolve) => {
    release = resolve;
  });
  let mediaPosts = 0;
  let completions = 0;
  await page.route('**/api/v1/admin/catalog-uploads/complete', async (route) => {
    completions++;
    await route.fulfill({ json: { success: true, data: {} } });
  });
  await page.route(`**/api/v1/admin/products/${product.id}/media`, async (route) => {
    mediaPosts++;
    await route.fulfill({ json: { success: true, data: {} } });
  });
  await page.route(uploadUrl, async (route) => {
    await blockedUpload;
    await route.fulfill({ status: 200 });
  });
  try {
    const put = page.waitForRequest(uploadUrl);
    await dialog.getByRole('button', { name: 'Thêm hình ảnh hoặc video' }).click();
    await put;
    await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Hủy', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/products/${product.id}$`));
    await expect(dialog).toHaveCount(0);
    release();
    await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
    expect(completions).toBe(0);
    expect(mediaPosts).toBe(0);
  } finally {
    release();
  }
});

for (const committed of [false, true]) {
  test(`media retry ${committed ? 'reconciles a commit after a lost response' : 'reuses the verified upload'}`, async ({
    page,
  }) => {
    const dialog = await openMediaEditor(page);
    const { uploadUrl, storageKey } = await routeUploadIntent(page);
    let putRequests = 0;
    let mediaPosts = 0;
    await page.route(uploadUrl, async (route) => {
      putRequests++;
      await route.fulfill({ status: 200 });
    });
    await page.route('**/api/v1/admin/catalog-uploads/complete', (route) =>
      route.fulfill({ json: { success: true, data: { assetId: 'review', storageKey } } }),
    );
    await page.route(`**/api/v1/admin/products/${product.id}/media`, async (route) => {
      mediaPosts++;
      expect(route.request().postDataJSON()).toMatchObject({ storageKey });
      if (mediaPosts === 1) {
        if (committed) {
          await page.route(`**/api/v1/admin/products/${product.id}`, (detail) =>
            detail.fulfill({
              json: {
                success: true,
                data: { ...product, media: [{ id: 'saved', mediaType: 'IMAGE', storageKey }] },
              },
            }),
          );
        }
        await route.fulfill({
          status: 500,
          json: {
            success: false,
            code: 'INTERNAL_ERROR',
            message: 'Lỗi lưu bản ghi thử nghiệm.',
            path: '/media',
            timestamp: '2026-12-16T10:00:00Z',
          },
        });
        return;
      }
      await route.fulfill({ json: { success: true, data: {} } });
    });
    await dialog.getByRole('button', { name: 'Thêm hình ảnh hoặc video' }).click();
    await expect(dialog.getByText('Không lưu được hình ảnh hoặc video. Vui lòng thử lại.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Thêm hình ảnh hoặc video' }).click();
    await expect(dialog).toHaveCount(0);
    expect(putRequests).toBe(1);
    expect(mediaPosts).toBe(committed ? 1 : 2);
  });
}

test('catalog row keeps the slug and full ID accessible with a floating keyboard menu', async ({
  page,
}) => {
  await fixtureApi(page);
  const slug = 'locen-thiet-ke-indigo-san-pham-mau-ten-dai-va-duong-dan-dai';
  await page.route('**/api/v1/admin/products?*', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          page: 0,
          size: 20,
          totalItems: 1,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false,
          items: [
            {
              ...product,
              slug,
              brandName: 'LOCEN Studio',
              variantCount: 0,
              activeVariantCount: 0,
              isDeleted: false,
            },
          ],
        },
      },
    }),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/products');
  const row = page.getByRole('row', { name: /Áo khoác An/ });
  await expect(row.getByText(slug, { exact: true })).toHaveAttribute('title', slug);
  await expect(row.getByText(`#${product.id.slice(-12)}`)).toHaveAttribute('title', product.id);
  await expect(row.getByRole('button', { name: 'Sao chép ID' })).toBeVisible();
  await expect(row.getByText('0/0', { exact: true })).toBeVisible();
  const action = row.getByRole('button', { name: 'Thao tác' });
  const originalHeight = (await row.boundingBox())?.height;
  await action.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  expect((await row.boundingBox())?.height).toBe(originalHeight);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(action).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
});
