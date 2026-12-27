import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { QuickEditPreview } from './QuickEditPreview';

describe('catalog quick edit preview', () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  function button(name: string) {
    const match = [...document.querySelectorAll('button')].find(
      (element) =>
        element.textContent?.trim() === name || element.getAttribute('aria-label') === name,
    );
    if (!match) throw new Error('Missing button ' + name);
    return match;
  }

  function change<T extends HTMLInputElement | HTMLSelectElement>(selector: string, value: string) {
    const input = document.querySelector<T>(selector);
    if (!input) throw new Error('Missing field ' + selector);
    act(() => {
      input.value = value;
      Simulate.change(input);
    });
  }

  it('shows the brand status only, keeps Save unavailable and returns focus on close', () => {
    act(() =>
      root.render(
        <QuickEditPreview
          resource="brand"
          record={{ name: 'Alpha', status: 'ACTIVE' }}
          onSave={vi.fn()}
          onReadCurrent={vi.fn()}
        />,
      ),
    );
    const trigger = button('Sửa nhanh Alpha');
    act(() => {
      trigger.focus();
      trigger.click();
    });
    expect(document.querySelector('input[type="number"]')).toBeNull();
    expect(button('Xem lại thay đổi').disabled).toBe(true);
    change<HTMLSelectElement>('select', 'INACTIVE');
    act(() => button('Xem lại thay đổi').click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Đang hoạt động → Ngừng hoạt động',
    );
    expect(button('Lưu thay đổi').disabled).toBe(true);
    act(() => button('Đóng').click());
    expect(document.activeElement).toBe(trigger);
  });

  it('checks the category sort order and previews both changes and their impact', () => {
    act(() =>
      root.render(
        <QuickEditPreview
          resource="category"
          record={{ name: 'Shoes', status: 'ACTIVE', sortOrder: null }}
          onSave={vi.fn()}
          onReadCurrent={vi.fn()}
        />,
      ),
    );
    act(() => button('Sửa nhanh Shoes').click());
    change<HTMLSelectElement>('select', 'INACTIVE');
    change<HTMLInputElement>('input[type="number"]', '1.5');
    expect(document.querySelector('[role="alert"]')).toBeTruthy();
    expect(button('Xem lại thay đổi').disabled).toBe(true);
    change<HTMLInputElement>('input[type="number"]', '2147483648');
    expect(button('Xem lại thay đổi').disabled).toBe(true);
    change<HTMLInputElement>('input[type="number"]', '0');
    act(() => button('Xem lại thay đổi').click());
    const impact = document.querySelector('[role="dialog"]')?.textContent;
    expect(impact).toContain('Chưa đặt → 0');
    expect(impact).toContain('danh mục con');
    expect(impact).toContain('cùng nhóm cha');
    expect(button('Lưu thay đổi').disabled).toBe(true);
    act(() => button('Quay lại').click());
    expect(document.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('0');
  });

  it('loads the latest Category after a 409 and requires review before sending the fresh version', async () => {
    const error = new AppError({
      success: false,
      code: 'CONCURRENT_MODIFICATION',
      message: 'Changed',
      path: '',
      timestamp: '',
    });
    const onSave = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);
    const onReadCurrent = vi.fn().mockResolvedValue({
      name: 'Shoes',
      status: 'INACTIVE',
      sortOrder: 12,
      writeVersion: '8',
    });
    act(() =>
      root.render(
        <QuickEditPreview
          resource="category"
          record={{ name: 'Shoes', status: 'ACTIVE', sortOrder: 4, writeVersion: '7' }}
          onSave={onSave}
          onReadCurrent={onReadCurrent}
        />,
      ),
    );
    act(() => button('Sửa nhanh Shoes').click());
    change<HTMLInputElement>('input[type="number"]', '30');
    act(() => button('Xem lại thay đổi').click());
    await act(() => {
      button('Lưu thay đổi').click();
      return Promise.resolve();
    });

    expect(onSave).toHaveBeenCalledExactlyOnceWith({ writeVersion: '7', sortOrder: 30 });
    expect(onReadCurrent).toHaveBeenCalledOnce();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Trạng thái hiện tại: Ngừng hoạt động. Thứ tự hiện tại: 12.',
    );
    expect(document.querySelector<HTMLSelectElement>('select')?.value).toBe('INACTIVE');

    act(() => button('Xem lại thay đổi').click());
    await act(() => {
      button('Lưu thay đổi').click();
      return Promise.resolve();
    });
    expect(onSave).toHaveBeenLastCalledWith({ writeVersion: '8', sortOrder: 30 });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
