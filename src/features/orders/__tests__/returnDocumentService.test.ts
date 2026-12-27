// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { isReturnPdf, downloadReturnDocument, uploadReturnDocument } from '../services/returnDocumentService';
import type { OrderReturn } from '../services/orderReturnService';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), requestBlob: vi.fn() }));
vi.mock('@/shared/lib/axios', () => ({ apiClient: mocks, requestBlob: mocks.requestBlob }));

const entry: OrderReturn = {
  orderId: 'order-1', id: 'return-1', status: 'REQUESTED', reason: 'DEFECTIVE',
  note: '', createdAt: '2026-11-24T00:00:00Z', items: [],
};
const path = '/admin/orders/order-1/returns/return-1/documents';
const fixture = new File(['%PDF-fixture'], 'evidence.pdf', { type: 'application/pdf' });
const document = { assetId: 'asset-1', filename: fixture.name, contentType: fixture.type, sizeBytes: fixture.size };

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('private Return documents contract', () => {
  it('validates one non-empty PDF and rejects paths and larger files', () => {
    expect(isReturnPdf(fixture)).toBe(true);
    expect(isReturnPdf(new File(['data'], '../bad.pdf', { type: 'application/pdf' }))).toBe(false);
    expect(isReturnPdf(new File(['data'], 'bad.pdf', { type: 'text/html' }))).toBe(false);
    expect(isReturnPdf(new File([], 'empty.pdf'))).toBe(false);
    expect(isReturnPdf(new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'oversize.pdf'))).toBe(false);
  });

  it('passes checksum and uploads without app identity, waiting for the server scan', async () => {
    const known = {
      assetId: 'asset-1', state: 'UPLOADING', uploadMode: 'SINGLE', partCount: 1, partSize: 0, uploadedParts: [],
    };
    const target = { uploadUrl: 'https://storage.example.test/signed-put', contentType: fixture.type, sizeBytes: fixture.size };
    mocks.post.mockResolvedValueOnce(known).mockResolvedValueOnce(target).mockResolvedValueOnce({
      ...known, state: 'PENDING_SCAN',
    });
    const put = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', put);
    const signal = new AbortController().signal;
    const progress = vi.fn();
    const session = vi.fn();
    await expect(uploadReturnDocument(entry, fixture, 'retry-key', signal, progress, session))
      .resolves.toMatchObject({ state: 'PENDING_SCAN' });
    const payload = mocks.post.mock.calls[0][1] as { sha256: string };
    expect(payload.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(mocks.post).toHaveBeenNthCalledWith(1, `${path}/uploads`, {
      requestKey: 'retry-key', filename: 'evidence.pdf', sizeBytes: fixture.size,
      contentType: 'application/pdf', sha256: payload.sha256,
    }, { signal });
    expect(put).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ href: target.uploadUrl }), {
      method: 'PUT', body: fixture, signal, credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/pdf' },
    });
    expect(mocks.post).toHaveBeenNthCalledWith(3, `${path}/uploads/asset-1/complete`, undefined, { signal });
    expect(progress).toHaveBeenCalledExactlyOnceWith(1, 1);
    expect(session).toHaveBeenCalledExactlyOnceWith(known);
  });

  it('reissues an expired short ticket once and transfers only via the authenticated API', async () => {
    const signal = new AbortController().signal;
    mocks.post.mockResolvedValueOnce({ url: `/api/v1${path}/asset-1/content?ticket=123.fir-st` })
      .mockResolvedValueOnce({ url: `/api/v1${path}/asset-1/content?ticket=123.se-cond` });
    mocks.requestBlob.mockRejectedValueOnce(new AppError({
      success: false, code: 'STORAGE_OBJECT_NOT_FOUND', message: 'not found', path: '', timestamp: '',
    })).mockResolvedValueOnce({ data: fixture });
    await expect(downloadReturnDocument(entry, document, signal)).resolves.toEqual(fixture);
    expect(mocks.post).toHaveBeenCalledTimes(2);
    expect(mocks.requestBlob).toHaveBeenNthCalledWith(2, {
      method: 'GET', url: `${path}/asset-1/content`, params: { ticket: '123.se-cond' }, signal,
    });
  });

  it('never passes an external ticket URL to the authenticated API client', async () => {
    mocks.post.mockResolvedValue({ url: 'https://external.example.test/content?ticket=123.signed' });
    await expect(downloadReturnDocument(entry, document, new AbortController().signal)).rejects.toThrow();
    expect(mocks.requestBlob).not.toHaveBeenCalled();
  });
});
