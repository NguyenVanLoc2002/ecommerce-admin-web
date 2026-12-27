import { webcrypto } from 'node:crypto';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { readLoyaltyPendingRecovery, sendLoyaltyIntent } from '../lib/loyaltyIntent';

const payload = { action: 'REFUND', reason: 'private reason', documentRef: 'private ref' };
const send = (request: (key: string) => Promise<string>, input = payload, actor = 'fixture actor') =>
  sendLoyaltyIntent(actor, 'redemption:r1:action', input, request);

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
  let active = false;
  Object.defineProperty(navigator, 'locks', {
    configurable: true, value: { request: async (_name: string, _options: unknown, receive: (lock: object | null) => Promise<unknown>) => {
      if (active) return receive(null);
      active = true;
      try { return await receive({}); } finally { active = false; }
    } },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'locks');
});

describe('Loyalty write reconciliation', () => {
  it('replays the same request key after a lost response, without storing reason or document', async () => {
    const request = vi.fn().mockRejectedValueOnce(new AxiosError('timeout')).mockResolvedValueOnce('receipt');
    await expect(send(request)).rejects.toThrow('timeout');
    expect(window.localStorage.length).toBe(1);
    const storageKey = window.localStorage.key(0) ?? '';
    expect(storageKey).not.toContain('r1');
    const persisted = window.localStorage.getItem(storageKey);
    expect(persisted).not.toContain(payload.reason);
    expect(persisted).not.toContain(payload.documentRef);
    await expect(send(request)).resolves.toBe('receipt');
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]).toEqual(request.mock.calls[0]);
    await expect(send(request)).rejects.toThrow('vừa được xác nhận');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('blocks changed commands until unknown first result is checked, and excludes another tab', async () => {
    let release: () => void = () => undefined;
    const notify = new Promise<void>((resolve) => { release = resolve; });
    let entered: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => { entered = resolve; });
    const request = vi.fn(async () => { entered(); await notify; throw new AxiosError('timeout'); });
    const first = send(request);
    await ready;
    await expect(send(request)).rejects.toThrow('tab khác');
    release();
    await expect(first).rejects.toThrow('timeout');
    await expect(send(request, { ...payload, reason: 'changed' })).rejects.toThrow('chưa rõ kết quả');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not re-use a stale version key after the server confirms a conflict', async () => {
    const error = new AppError({ success: false, code: 'CONCURRENT_MODIFICATION', message: 'stale', path: '', timestamp: '' });
    const request = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce('ok');
    await expect(send(request)).rejects.toBe(error);
    expect(window.localStorage.length).toBe(0);
    await expect(send(request, { ...payload, reason: 'new intent' })).resolves.toBe('ok');
    expect(request.mock.calls[1]).not.toEqual(request.mock.calls[0]);
  });

  it('keeps safe original coordinates across reload for F12 and replays same key only with original content', async () => {
    const original = { kind: 'assignment', body: { revision: 4, assigneeId: null, reason: 'private reason' } };
    const safe = { kind: 'assignment', revision: 4, assigneeId: null };
    const op = 'redemption:r1:operations';
    const request = vi.fn().mockRejectedValueOnce(new AxiosError('timeout')).mockResolvedValueOnce('receipt');
    await expect(sendLoyaltyIntent('actor', op, original, request, safe)).rejects.toThrow('timeout');
    expect(await readLoyaltyPendingRecovery('actor', op)).toEqual(safe);
    const stored = window.localStorage.getItem(window.localStorage.key(0) ?? '');
    expect(stored).not.toContain('private reason');
    expect(await readLoyaltyPendingRecovery('different actor', op)).toBeUndefined();
    await expect(sendLoyaltyIntent('actor', op, { ...original, body: { ...original.body, revision: 5 } }, request, safe)).rejects.toThrow('chưa rõ kết quả');
    await expect(sendLoyaltyIntent('actor', op, original, request, safe)).resolves.toBe('receipt');
    expect(request.mock.calls[1]).toEqual(request.mock.calls[0]);
    expect(await readLoyaltyPendingRecovery('actor', op)).toBeUndefined();
  });

  it('does not write when secure browser locks are unavailable', async () => {
    Reflect.deleteProperty(navigator, 'locks');
    const request = vi.fn().mockResolvedValue('ok');
    await expect(send(request)).rejects.toThrow('HTTPS');
    expect(request).not.toHaveBeenCalled();
  });
});
