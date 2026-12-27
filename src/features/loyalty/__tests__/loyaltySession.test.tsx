import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { GLOBAL_SCOPE } from '@/features/users/types/staffPermission.types';
import { staffPermissionService } from '@/features/users/services/staffPermissionService';
import { useAuthStore } from '@/shared/stores/authStore';
import { useLoyaltyCapabilities, useLoyaltyMutation } from '../hooks/useLoyalty';
import { sendLoyaltyIntent } from '../lib/loyaltyIntent';
import { loyaltyService } from '../services/loyaltyService';

vi.mock('../lib/loyaltyIntent', () => ({
  sendLoyaltyIntent: vi.fn((_actor: string, _op: string, _body: unknown, request: (key: string) => Promise<unknown>) =>
    request('fixture-key')),
}));

const userId = '63000000-0000-4000-8000-000000000001';
const email = 'loyalty-refresh@example.test';
const jwt = 'test.' + btoa(JSON.stringify({ sub: email, roles: ['ADMIN'] })) + '.test';
const request = vi.fn((_body: string, _key: string) => Promise.resolve('confirmed'));

function Probe() {
  const capabilities = useLoyaltyCapabilities();
  const mutation = useLoyaltyMutation('redemption:fixture:action', request);
  return <div>
    <span>{capabilities.data?.join(',')}</span>
    <button onClick={() => mutation.mutate('fixture')}>Submit</button>
    <span>{mutation.data}</span>
  </div>;
}

it('queries capabilities after sub-only refresh and keeps the same server-owned intent actor UUID', async () => {
  const own = vi.spyOn(staffPermissionService, 'getOwn').mockResolvedValue({
    userId, active: true, roles: ['ADMIN'], scope: GLOBAL_SCOPE, version: '1:1', permissions: [],
  });
  const caps = vi.spyOn(loyaltyService, 'capabilities').mockResolvedValue(['READ', 'HISTORY', 'HANDOVER']);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const dispatch = (callback: () => void) => act(() => {
    callback();
    return Promise.resolve();
  });
  const waitFor = (assertion: () => void) => vi.waitFor(async () => {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
    assertion();
  });
  try {
    useAuthStore.getState().setSession({ accessToken: jwt, user: { id: userId, email, roles: ['ADMIN'] } });
    await dispatch(() => root.render(<QueryClientProvider client={client}><Probe /></QueryClientProvider>));
    await waitFor(() => expect(container.textContent).toContain('READ,HISTORY,HANDOVER'));
    await dispatch(() => container.querySelector('button')?.click());
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(sendLoyaltyIntent).toHaveBeenLastCalledWith(userId, 'redemption:fixture:action', 'fixture', expect.any(Function));

    // Actual Backend refresh shape: accessToken only, no user/id claim.
    await dispatch(() => useAuthStore.getState().setSession({ accessToken: jwt }));
    expect(useAuthStore.getState().user?.id).toBeUndefined();
    expect(useAuthStore.getState().user?.email).toBe(email);
    await waitFor(() => expect(container.textContent).toContain('READ,HISTORY,HANDOVER'));
    await waitFor(() => expect(own).toHaveBeenCalledTimes(2));
    expect(caps.mock.calls.length).toBeGreaterThanOrEqual(2);
    await dispatch(() => container.querySelector('button')?.click());
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(sendLoyaltyIntent).toHaveBeenLastCalledWith(userId, 'redemption:fixture:action', 'fixture', expect.any(Function));
  } finally {
    await dispatch(() => root.unmount());
    client.clear();
    useAuthStore.getState().clear();
    own.mockRestore();
    caps.mockRestore();
    container.remove();
  }
});
