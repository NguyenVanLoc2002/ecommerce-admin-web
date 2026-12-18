import { AxiosError } from 'axios';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import {
  acknowledgeReconciledStockIntent, identifyStockIntent, StockIntentError,
  stockIntentDisposition, submitStockIntent, withStockIntentLock,
} from '../utils/stockIntent';

const request = {
  warehouseId: 'private-warehouse', variantId: 'private-variant', quantity: -2,
  movementType: 'ADJUST' as const, note: 'private stock reason', expectedVersion: 11,
};
const actor = 'reviewer@example.test';
const now = 42_000;
const appError = (code: string) => new AppError({ success: false, code, path: '', timestamp: '', message: code });

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('stock operation retry journal', () => {
  it('reuses the opaque key and exact old version after a lost response and reload', async () => {
    const send = vi.fn()
      .mockRejectedValueOnce(new AxiosError('connection timed out'))
      .mockResolvedValueOnce('same movement');
    const identity = await identifyStockIntent(actor, request);
    const options = { storage: localStorage, identity, request, now, makeKey: () => 'key-original', send };
    await expect(submitStockIntent(options)).rejects.toThrow('connection timed out');

    const persisted = localStorage.getItem(identity.storageKey);
    expect(persisted).toContain('key-original');
    expect(persisted).not.toContain(request.note);
    expect(identity.storageKey).not.toContain(actor);
    expect(identity.storageKey).not.toContain(request.warehouseId);

    const refreshed = { ...request, expectedVersion: 12 };
    const restored = await identifyStockIntent(actor, refreshed);
    expect(stockIntentDisposition(localStorage, restored, now + 90_000)).toBe('replay');
    await expect(submitStockIntent({
      ...options, identity: restored, request: refreshed, now: now + 90_000, makeKey: () => 'key-duplicate',
    })).resolves.toBe('same movement');
    expect(send.mock.calls).toEqual([[request, 'key-original'], [request, 'key-original']]);
    expect(localStorage.getItem(identity.storageKey)).toBeNull();
  });

  it('blocks changed input while the old result is unknown and does not promise success', async () => {
    const send = vi.fn().mockRejectedValue(appError('IDEMPOTENCY_REQUEST_IN_PROGRESS'));
    const identity = await identifyStockIntent(actor, request);
    await expect(submitStockIntent({
      storage: localStorage, identity, request, now, makeKey: () => 'original', send,
    })).rejects.toThrow('IDEMPOTENCY_REQUEST_IN_PROGRESS');
    const changed = { ...request, note: 'different note' };
    const changedIdentity = await identifyStockIntent(actor, changed);
    await expect(submitStockIntent({
      storage: localStorage, identity: changedIdentity, request: changed, now, makeKey: () => 'new', send,
    })).rejects.toBeInstanceOf(StockIntentError);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('retains an unknown write if the operator loses permission on replay', async () => {
    const send = vi.fn().mockRejectedValueOnce(new AxiosError('offline')).mockRejectedValueOnce(appError('FORBIDDEN'));
    const identity = await identifyStockIntent(actor, request);
    const opts = { storage: localStorage, identity, request, now, makeKey: () => 'original', send };
    await expect(submitStockIntent(opts)).rejects.toThrow('offline');
    await expect(submitStockIntent(opts)).rejects.toThrow('FORBIDDEN');
    expect(stockIntentDisposition(localStorage, identity, now)).toBe('replay');
  });

  it('does not keep a newly rejected stale version and does not silently remove an expired unknown write', async () => {
    const identity = await identifyStockIntent(actor, request);
    const send = vi.fn().mockRejectedValueOnce(appError('CONCURRENT_MODIFICATION')).mockRejectedValueOnce(new AxiosError('offline'));
    const opts = { storage: localStorage, identity, request, now, makeKey: () => 'original', send };
    await expect(submitStockIntent(opts)).rejects.toThrow('CONCURRENT_MODIFICATION');
    expect(stockIntentDisposition(localStorage, identity, now)).toBe('new');
    await expect(submitStockIntent(opts)).rejects.toThrow('offline');
    expect(() => acknowledgeReconciledStockIntent(localStorage, identity, now)).toThrow(StockIntentError);
    const tomorrow = now + 86_400_000;
    expect(() => stockIntentDisposition(localStorage, identity, tomorrow)).toThrow(StockIntentError);
    acknowledgeReconciledStockIntent(localStorage, identity, tomorrow);
    expect(stockIntentDisposition(localStorage, identity, tomorrow)).toBe('new');
  });

  it('returns the confirmed movement even if the browser fails to remove its retry marker', async () => {
    const identity = await identifyStockIntent(actor, request);
    const send = vi.fn().mockResolvedValue('confirmed movement');
    const cleanup = vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => {
      throw new DOMException('Storage policy changed', 'SecurityError');
    });
    try {
      await expect(submitStockIntent({
        storage: localStorage, identity, request, now, makeKey: () => 'original', send,
      })).resolves.toBe('confirmed movement');
      expect(stockIntentDisposition(localStorage, identity, now)).toBe('replay');
    } finally {
      cleanup.mockRestore();
    }
  });

  it('does not start a simultaneous request when another browser tab holds this warehouse/SKU lock', async () => {
    const identity = await identifyStockIntent(actor, request);
    const lockRequest = vi.fn((_key: string, _options: LockOptions, action: (lock: Lock | null) => unknown) => action(null));
    vi.stubGlobal('navigator', { locks: { request: lockRequest } });
    const send = vi.fn();
    await expect(withStockIntentLock(identity, send)).rejects.toThrow('Một tab khác');
    expect(lockRequest.mock.calls[0]?.[0]).toBe(identity.storageKey);
    expect(send).not.toHaveBeenCalled();
  });
});
