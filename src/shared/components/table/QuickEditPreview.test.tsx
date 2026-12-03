import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    act(() => root.render(<QuickEditPreview resource="brand" name="Alpha" status="ACTIVE" />));
    const trigger = button('Quick edit Alpha');
    act(() => {
      trigger.focus();
      trigger.click();
    });
    expect(document.querySelector('input[type="number"]')).toBeNull();
    expect(button('Review changes').disabled).toBe(true);
    change<HTMLSelectElement>('select', 'INACTIVE');
    act(() => button('Review changes').click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Active → Inactive');
    expect(button('Save changes').disabled).toBe(true);
    act(() => button('Close').click());
    expect(document.activeElement).toBe(trigger);
  });

  it('checks the category sort order and previews both changes and their impact', () => {
    act(() =>
      root.render(
        <QuickEditPreview resource="category" name="Shoes" status="ACTIVE" sortOrder={null} />,
      ),
    );
    act(() => button('Quick edit Shoes').click());
    change<HTMLSelectElement>('select', 'INACTIVE');
    change<HTMLInputElement>('input[type="number"]', '1.5');
    expect(document.querySelector('[role="alert"]')).toBeTruthy();
    expect(button('Review changes').disabled).toBe(true);
    change<HTMLInputElement>('input[type="number"]', '2147483648');
    expect(button('Review changes').disabled).toBe(true);
    change<HTMLInputElement>('input[type="number"]', '0');
    act(() => button('Review changes').click());
    const impact = document.querySelector('[role="dialog"]')?.textContent;
    expect(impact).toContain('Not set → 0');
    expect(impact).toContain('child categories');
    expect(impact).toContain('siblings');
    expect(button('Save changes').disabled).toBe(true);
    act(() => button('Back').click());
    expect(document.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('0');
  });
});
