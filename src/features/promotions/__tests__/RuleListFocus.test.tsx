import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConfirmDialogProvider } from '@/shared/components/ui/ConfirmDialog';
import { RuleList } from '../components/RuleList';

const { remove } = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock('../services/promotionService', () => ({ promotionService: { removeRule: remove } }));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let queryClient: QueryClient;
const rule = { id: 'temporary-rule', promotionId: 'temporary-promotion', ruleType: 'FIRST_ORDER' as const, ruleValue: 'true', description: null, createdAt: '' };
const recheckWrite = () => Promise.resolve(true);

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  queryClient = new QueryClient();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  queryClient.clear();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

function render(present: boolean) {
  act(() => root.render(<QueryClientProvider client={queryClient}>
    <ConfirmDialogProvider><RuleList promotionId={rule.promotionId} scope="ORDER" rules={present ? [rule] : []}
      canWrite recheckWrite={recheckWrite} /></ConfirmDialogProvider>
  </QueryClientProvider>));
}

function dialogButton(label: string) {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')).find((button) => button.textContent === label)!;
}

it('restores the live opener on cancel, then targets Add Rule only after successful removal commits', async () => {
  let finish!: () => void;
  remove.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
  render(true);
  const opener = container.querySelector<HTMLButtonElement>('button[aria-label^="Gỡ điều kiện:"]')!;
  const addButton = Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Thêm điều kiện');
  opener.focus();
  await act(() => Promise.resolve(opener.click()));
  await act(() => Promise.resolve(dialogButton('Hủy').click()));
  expect(document.activeElement).toBe(opener);
  expect(remove).not.toHaveBeenCalled();

  await act(() => Promise.resolve(opener.click()));
  await act(() => Promise.resolve(dialogButton('Gỡ điều kiện').click()));
  expect(remove).toHaveBeenCalledExactlyOnceWith(rule.promotionId, rule.id);
  await act(() => Promise.resolve(finish()));
  expect(opener.isConnected).toBe(true);
  expect(document.activeElement).toBe(opener);
  render(false);
  expect(opener.isConnected).toBe(false);
  expect(document.activeElement).toBe(addButton);
});
