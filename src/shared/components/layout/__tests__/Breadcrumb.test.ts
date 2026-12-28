import { describe, expect, it } from 'vitest';
import { buildCrumbs } from '../breadcrumbUtils';

describe('buildCrumbs', () => {
  it('hides unresolved route ids until a human-readable label is available', () => {
    const crumbs = buildCrumbs('/products/011396e7-600c-5952-90ed-123456789abc');

    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      'Trang quản trị',
      'Danh mục hàng hóa',
      'Sản phẩm',
      'Đang tải…',
    ]);
  });

  it('uses dynamic labels for loaded entity breadcrumbs', () => {
    const crumbs = buildCrumbs('/products/011396e7-600c-5952-90ed-123456789abc', {
      '/products/011396e7-600c-5952-90ed-123456789abc': 'Routine Running Shorts 116',
    });

    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      'Trang quản trị',
      'Danh mục hàng hóa',
      'Sản phẩm',
      'Routine Running Shorts 116',
    ]);
  });

  it('supports nested detail paths without exposing the parent entity id', () => {
    const crumbs = buildCrumbs('/vouchers/011396e7-600c-5952-90ed-123456789abc/usages', {
      '/vouchers/011396e7-600c-5952-90ed-123456789abc': 'SPRING20',
    });

    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      'Trang quản trị',
      'Tiếp thị',
      'Mã giảm giá',
      'SPRING20',
      'Lịch sử sử dụng mã giảm giá',
    ]);
  });

  it('inserts sales grouping for operational payment routes', () => {
    const crumbs = buildCrumbs('/payments/pay-001', {
      '/payments/pay-001': 'PAY20260520001',
    });

    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      'Trang quản trị',
      'Bán hàng',
      'Thanh toán',
      'PAY20260520001',
    ]);
  });

  it('does not repeat the stock label within the inventory section', () => {
    expect(buildCrumbs('/inventory/stock').map(({ label }) => label)).toEqual([
      'Trang quản trị', 'Kho và tồn kho', 'Tồn kho',
    ]);
  });

  it('keeps explicit integration route labels user-friendly', () => {
    const crumbs = buildCrumbs('/integrations/payment-providers/paypal');

    expect(crumbs.map((crumb) => crumb.label)).toEqual([
      'Trang quản trị',
      'Tích hợp',
      'Đối tác thanh toán',
      'PayPal',
    ]);
  });
});
