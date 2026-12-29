import { expect, test, chromium, type Locator, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type axeCore from 'axe-core';
import { fixtureApi } from './wave-0-fixtures';

const require = createRequire(import.meta.url);
const fixtureURL = 'http://127.0.0.1:4386/e2e/fixtures/overlays.html';

async function audit(locator: Locator) {
  await expect(locator).toBeVisible();
  const violations = await locator.evaluate(async (element) => {
    const axe = (window as unknown as { axe: typeof axeCore }).axe;
    const result = await axe.run(element, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] });
    return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }));
  });
  expect(violations).toEqual([]);
}

test('compares frozen Indigo brandbar and shell divider to the real app', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixtureApi(page);
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const brandbar = await page.screenshot({ path: info.outputPath('brandbar-actual.png'), clip: { x: 0, y: 0, width: 224, height: 66 } });
  const divider = await page.screenshot({ path: info.outputPath('shell-divider-actual.png'), clip: { x: 0, y: 65, width: 1400, height: 2 } });
  expect(brandbar).toMatchSnapshot('design-1.0.0-brandbar.png', { threshold: 0.12, maxDiffPixels: 380 });
  expect(divider).toMatchSnapshot('design-1.0.0-shell-divider.png', { threshold: 0.02, maxDiffPixels: 0 });
});

test('axe covers real sidebar, table, drawer, dialog and form', async ({ page }) => {
  await fixtureApi(page);
  await page.goto('/brands');
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  await audit(page.getByRole('navigation', { name: 'Điều hướng chính' }));
  await audit(page.getByRole('table'));
  await expect(page.getByRole('cell', { name: '17/12/2026', exact: true })).toBeVisible();

  const trigger = page.getByRole('button', { name: 'Thao tác' });
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true }).click();
  await audit(page.getByRole('dialog', { name: 'Chỉnh sửa thương hiệu' }));
  await audit(page.locator('#brand-form'));
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Xóa', exact: true }).click();
  await audit(page.getByRole('dialog', { name: 'Xóa thương hiệu?' }));
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Điều hướng', exact: true }).click();
  await audit(page.getByRole('dialog', { name: 'LOCEN STUDIO' }));
});

test('row menu flips above the trigger when the bottom edge leaves insufficient space', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 450 });
  await fixtureApi(page);
  await page.goto('/brands');
  const trigger = page.getByRole('button', { name: 'Thao tác' });
  await expect(trigger).toBeVisible();
  await trigger.evaluate((element) => {
    // Place the real trigger at a deterministic edge without changing menu geometry.
    Object.assign(element.style, { position: 'fixed', bottom: '8px', right: '24px' });
  });
  await trigger.press('Enter');
  const menu = page.getByRole('menu', { name: 'Thao tác' });
  await expect(menu).toBeVisible();
  const menuBox = await menu.boundingBox();
  const triggerBox = await trigger.boundingBox();
  expect(menuBox!.y + menuBox!.height).toBeLessThan(triggerBox!.y);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

async function checkNestedOverlays(page: Page, screenshotPath: string) {
  await page.goto(fixtureURL);
  const openDrawer = page.getByRole('button', { name: 'Mở bộ lọc' });
  await openDrawer.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Bộ lọc' });
  const openModal = drawer.getByRole('button', { name: 'Mở xác nhận' });
  await openModal.press('Enter');
  const modal = page.getByRole('dialog', { name: 'Xác nhận thay đổi' });
  await expect(modal).toBeFocused();

  const last = modal.getByRole('button', { name: 'Xác nhận và áp dụng thay đổi' });
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(modal.getByRole('button', { name: 'Đóng', exact: true })).toBeFocused();

  const area = modal.locator('.overlay-actions');
  const dimensions = await area.evaluate((element) => ({
    width: element.clientWidth, scrollWidth: element.scrollWidth,
    height: element.clientHeight, scrollHeight: element.scrollHeight,
    bottom: element.getBoundingClientRect().bottom,
    viewport: innerHeight,
  }));
  expect(dimensions.scrollWidth).toBe(dimensions.width);
  expect(dimensions.scrollHeight).toBe(dimensions.height);
  expect(dimensions.bottom).toBeLessThanOrEqual(dimensions.viewport);
  const textarea = modal.getByRole('textbox', { name: 'Lý do thay đổi' });
  const scrollable = await textarea.evaluate((element) => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowY === 'auto' && parent.scrollHeight > parent.clientHeight) return true;
    }
    return false;
  });
  expect(scrollable).toBe(true);
  await page.screenshot({ path: screenshotPath, animations: 'disabled' });

  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await expect(openModal).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden');
  await page.keyboard.press('Escape');
  await expect(openDrawer).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
}

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(`nested overlays and long footer labels fit ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await checkNestedOverlays(page, info.outputPath('nested-overlay.png'));
  });
}

test('nested overlays and long footer labels fit native browser zoom 125%', async ({ browserName }, info) => {
  expect(browserName).toBe('chromium');
  const profile = await mkdtemp(join(tmpdir(), 'locen-zoom-'));
  const preferences = join(profile, 'Default');
  await mkdir(preferences);
  await writeFile(join(preferences, 'Preferences'), JSON.stringify({
    partition: { default_zoom_level: { x: Math.log(1.25) / Math.log(1.2) } },
  }));
  const context = await chromium.launchPersistentContext(profile, {
    // Full Chromium applies profile zoom preferences. Headless shell ignores them.
    channel: 'chromium',
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--window-size=820,540'],
    viewport: null,
    reducedMotion: 'reduce',
  });
  try {
    const page = context.pages()[0];
    await page.goto(fixtureURL);
    expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(1.25, 2);
    await checkNestedOverlays(page, info.outputPath('nested-overlay.png'));
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});
