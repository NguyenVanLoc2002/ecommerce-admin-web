import { describe, expect, it } from 'vitest';
import {
  formatMissingQuoteFields,
  getAhamoveConnectionResultPresentation,
  getAhamoveQuoteHealthPresentation,
} from '../utils/ahamoveQuoteHealth';

describe('ahamoveQuoteHealth', () => {
  it('marks verified quotes as fully healthy', () => {
    expect(
      getAhamoveQuoteHealthPresentation({
        quoteReady: true,
        quoteVerified: true,
        missingQuoteFields: null,
      }),
    ).toEqual({
      label: 'Đã xác minh báo giá',
      helper: 'Lần kiểm tra gần nhất xác nhận hãng có thể báo giá.',
      variant: 'success',
    });
  });

  it('shows missing quote fields when quote setup is incomplete', () => {
    expect(
      getAhamoveQuoteHealthPresentation({
        quoteReady: false,
        quoteVerified: false,
        missingQuoteFields: ['pickupAddress', 'defaultServiceCode'],
      }),
    ).toEqual({
      label: 'Thiếu cấu hình báo giá',
      helper: 'Trường báo giá còn thiếu: pickupAddress, defaultServiceCode.',
      variant: 'warning',
    });
  });

  it('treats quoteReady=true and quoteVerified=false as ready but not failed', () => {
    expect(
      getAhamoveQuoteHealthPresentation({
        quoteReady: true,
        quoteVerified: false,
        missingQuoteFields: null,
      }),
    ).toEqual({
      label: 'Đã đủ cấu hình báo giá',
      helper: 'Đã đủ trường bắt buộc nhưng chưa xác minh báo giá thành công.',
      variant: 'info',
    });
  });

  it('summarizes successful connection checks without overstating quote success', () => {
    expect(
      getAhamoveConnectionResultPresentation({
        success: true,
        quoteReady: true,
        quoteVerified: false,
      }),
    ).toEqual({
      title: 'Đã kết nối, đủ cấu hình báo giá',
      variant: 'info',
    });
  });

  it('formats missing quote fields as a short inline list', () => {
    expect(formatMissingQuoteFields([' pickupAddress ', '', 'defaultServiceCode'])).toBe(
      'pickupAddress, defaultServiceCode',
    );
  });

  it('identifies an invalid kho lấy hàng clearly', () => {
    expect(formatMissingQuoteFields(['pickupWarehouse'])).toBe('kho lấy hàng');
  });
});
