// @vitest-environment node

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { submitMembershipIntent } from '../components/membershipAdjustmentIntent';

const values = new Map<string, string>();
const getItem = (key: string) => values.get(key) ?? null;
const setItem = (key: string, value: string) => { values.set(key, value); };
const removeItem = (key: string) => { values.delete(key); };
const held = new Set<string>();

async function request<T>(key: string, _options: { ifAvailable: true }, callback: (lock: object | null) => Promise<T>) {
  if (held.has(key)) return callback(null);
  held.add(key);
  try {
    return await callback({});
  } finally {
    held.delete(key);
  }
}

const input = {
  actorId: 'synthetic-actor',
  customerId: 'synthetic-customer',
  operation: 'propose',
  body: { availableDelta: 12, qualifyingDelta: 0, reason: 'evidence-only-in-memory', documentRef: 'DOC' },
  openedAt: 1,
};

function failure(code: string) {
  return new AppError({ success: false, code, message: 'error', path: '', timestamp: '' });
}

describe('durable Membership adjustment intent', () => {
  beforeEach(() => {
    values.clear();
    held.clear();
    vi.stubGlobal('navigator', { locks: { request } });
    vi.stubGlobal('window', { localStorage: { getItem, setItem, removeItem } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('retains one key on lost response, protects body, and allows only exact replay', async () => {
    const send = vi.fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('lost response')).mockResolvedValueOnce('stored receipt');
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('lost response');
    expect(JSON.stringify([...values])).not.toMatch(/synthetic|evidence-only-in-memory|DOC|availableDelta/);
    await expect(submitMembershipIntent({
      ...input, body: { ...input.body, availableDelta: 13 }, send,
    })).rejects.toThrow('Còn yêu cầu chưa rõ kết quả');
    expect(send).toHaveBeenCalledTimes(1);
    await expect(submitMembershipIntent({ ...input, send })).resolves.toBe('stored receipt');
    expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
    expect(send.mock.calls[0][0]).toMatch(/^[a-f0-9-]{36}$/i);
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('đã được xử lý từ tab khác');
  });

  it('does not allow two tabs to send the same open form in flight or after receipt', async () => {
    let finish!: (value: string) => void;
    let started!: () => void;
    const reachedServer = new Promise<void>((resolve) => { started = resolve; });
    const pending = new Promise<string>((resolve) => { finish = resolve; });
    const send = vi.fn(() => { started(); return pending; });
    const firstTab = submitMembershipIntent({ ...input, send });
    await reachedServer;
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('Một tab khác');
    finish('receipt');
    await expect(firstTab).resolves.toBe('receipt');
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('đã được xử lý từ tab khác');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('retains an earlier unknown key if replay access is revoked and isolates a different actor', async () => {
    const send = vi.fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockRejectedValueOnce(failure('FORBIDDEN'))
      .mockResolvedValue('receipt');
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('timeout');
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('Mã yêu cầu cũ được giữ');
    await expect(submitMembershipIntent({ ...input, actorId: 'other-actor', send })).resolves.toBe('receipt');
    await expect(submitMembershipIntent({ ...input, send })).resolves.toBe('receipt');
    expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
    expect(send.mock.calls[0]).not.toEqual(send.mock.calls[2]);
    expect(send.mock.calls[0]).toEqual(send.mock.calls[3]);
  });

  it('fails closed with no lock and retires a known server rejection', async () => {
    const send = vi.fn<(key: string) => Promise<string>>().mockRejectedValueOnce(failure('VALIDATION_ERROR')).mockResolvedValue('receipt');
    vi.stubGlobal('navigator', {});
    await expect(submitMembershipIntent({ ...input, send })).rejects.toThrow('Trình duyệt không hỗ trợ');
    expect(send).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', { locks: { request } });
    await expect(submitMembershipIntent({ ...input, send })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(values.size).toBe(0);
    await expect(submitMembershipIntent({ ...input, send })).resolves.toBe('receipt');
    expect(send.mock.calls[0]).not.toEqual(send.mock.calls[1]);
  });
});
