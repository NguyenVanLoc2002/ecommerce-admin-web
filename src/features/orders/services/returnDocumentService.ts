import { apiClient, requestBlob } from '@/shared/lib/axios';
import { AppError, type PaginatedResponse } from '@/shared/types/api.types';
import type { OrderReturn } from './orderReturnService';

export const RETURN_DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
const PDF = 'application/pdf';

export interface ReturnDocument {
  assetId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

interface ReturnDocumentPart {
  number: number;
  sizeBytes: number;
  etag: string;
}

export interface ReturnDocumentUpload {
  assetId: string;
  state: 'UPLOADING' | 'PENDING_SCAN' | 'AVAILABLE' | 'QUARANTINED' | 'DELETE_PENDING' | 'DELETED';
  uploadMode: 'SINGLE' | 'MULTIPART';
  expiresAt: string;
  partSize: number;
  partCount: number;
  uploadedParts: ReturnDocumentPart[];
}

function base(entry: OrderReturn) {
  return `/admin/orders/${encodeURIComponent(entry.orderId)}/returns/${encodeURIComponent(entry.id)}/documents`;
}

function uploadPath(entry: OrderReturn, id: string) {
  return `${base(entry)}/uploads/${encodeURIComponent(id)}`;
}

export function isReturnPdf(file: File) {
  return file.size > 0 && file.size <= RETURN_DOCUMENT_MAX_BYTES && file.name.length <= 180
    && file.name.trim() === file.name && file.name.length > 4 && /\.pdf$/i.test(file.name)
    && !/[\\/\p{Cc}\p{Cf}]/u.test(file.name) && (!file.type || file.type === PDF);
}

export function listReturnDocuments(entry: OrderReturn, page: number, signal: AbortSignal) {
  return apiClient.get<PaginatedResponse<ReturnDocument>>(base(entry), { params: { page, size: 20 }, signal });
}

export function getReturnDocumentUpload(entry: OrderReturn, id: string, signal: AbortSignal) {
  return apiClient.get<ReturnDocumentUpload>(uploadPath(entry, id), { signal });
}

export function abandonReturnDocumentUpload(entry: OrderReturn, id: string) {
  return apiClient.delete<void>(uploadPath(entry, id));
}

export function attachReturnDocument(entry: OrderReturn, id: string, replaces?: string) {
  return apiClient.put<ReturnDocument>(`${base(entry)}/${encodeURIComponent(id)}`, undefined, {
    params: replaces ? { replaces } : undefined,
  });
}

export function deleteReturnDocument(entry: OrderReturn, id: string) {
  return apiClient.delete<void>(`${base(entry)}/${encodeURIComponent(id)}`);
}

export async function uploadReturnDocument(
  entry: OrderReturn, file: File, key: string, signal: AbortSignal,
  onProgress: (completedParts: number, totalParts: number) => void,
  onSession: (upload: ReturnDocumentUpload) => void,
) {
  if (!isReturnPdf(file)) throw new Error('Chỉ chấp nhận tệp PDF hợp lệ, tối đa 20 MiB.');
  const bytes = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const sha256 = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const config = { signal };
  const created = await apiClient.post<ReturnDocumentUpload>(`${base(entry)}/uploads`, {
    requestKey: key, filename: file.name, sizeBytes: file.size, contentType: PDF, sha256,
  }, config);
  onSession(created);
  if (created.state !== 'UPLOADING') return created;
  const path = uploadPath(entry, created.assetId);
  const { uploadMode, partCount, partSize } = created;
  const multipart = uploadMode === 'MULTIPART';
  if ((!multipart && (uploadMode !== 'SINGLE' || partCount !== 1))
    || (multipart && (!Number.isInteger(partSize) || partSize <= 0 || partCount < 2 || partCount > 13
      || partCount !== Math.ceil(file.size / partSize)))) {
    throw new Error('Cấu hình tải tệp không hợp lệ.');
  }
  for (let number = 1; number <= partCount; number++) {
    signal.throwIfAborted();
    const piece = multipart ? file.slice((number - 1) * partSize, number * partSize) : file;
    if (!multipart || !created.uploadedParts.some((previous) => previous.number === number
      && previous.sizeBytes === piece.size && previous.etag)) {
      const target = await apiClient.post<{
        uploadUrl: string; sizeBytes: number; contentType: string | null;
      }>(`${path}/parts/${number}`, undefined, config);
      const uploadUrl = new URL(target.uploadUrl);
      const testOrigin = ['localhost', '127.0.0.1', '[::1]'].includes(uploadUrl.hostname)
        && uploadUrl.hostname === globalThis.location.hostname;
      if ((!testOrigin && uploadUrl.protocol !== 'https:') || uploadUrl.username || uploadUrl.password
        || target.sizeBytes !== piece.size || (multipart ? target.contentType != null : target.contentType !== PDF)) {
        throw new Error('Đích tải lên không hợp lệ.');
      }
      // The server's short-lived signed URL authorizes only this upload. Never send app cookies or JWTs.
      const result = await fetch(uploadUrl, {
        method: 'PUT', body: piece, signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        headers: target.contentType ? { 'Content-Type': target.contentType } : undefined,
      });
      if (!result.ok) throw new Error('Kho tệp không xác nhận tải lên.');
    }
    onProgress(number, partCount);
  }
  let body: { parts: { number: number; etag: string }[] } | undefined;
  if (multipart) {
    const verified = await getReturnDocumentUpload(entry, created.assetId, signal);
    if (verified.state !== 'UPLOADING') return verified;
    const parts = Array.from({ length: partCount }, (_, index) => {
      const number = index + 1;
      const length = Math.min(partSize, file.size - index * partSize);
      const part = verified.uploadedParts.find((received) => received.number === number && received.sizeBytes === length);
      if (!part?.etag) throw new Error('Kho tệp chưa xác nhận đủ các phần.');
      return { number, etag: part.etag };
    });
    body = { parts };
  }
  return apiClient.post<ReturnDocumentUpload>(`${path}/complete`, body, config);
}

const apiPrefix = '/api/v1';

export async function downloadReturnDocument(entry: OrderReturn, document: ReturnDocument, signal: AbortSignal) {
  const path = `${base(entry)}/${encodeURIComponent(document.assetId)}`;
  async function getBytes() {
    const ticket = await apiClient.post<{ url: string; expiresAt: string }>(`${path}/download`, undefined, { signal });
    if (!ticket.url.startsWith(`${apiPrefix}${path}/content?`)) throw new Error('Liên kết tải tệp không hợp lệ.');
    const content = new URL(ticket.url, 'https://ticket.invalid');
    const signature = content.searchParams.get('ticket');
    if (content.origin !== 'https://ticket.invalid' || content.pathname !== `${apiPrefix}${path}/content`
      || !signature || !/^\d{1,16}\.[A-Za-z0-9_-]{1,70}$/.test(signature)) {
      throw new Error('Liên kết tải tệp không hợp lệ.');
    }
    const response = await requestBlob({ method: 'GET', url: `${path}/content`, params: { ticket: signature }, signal });
    if (response.data.type !== PDF || response.data.size !== document.sizeBytes) throw new Error('Tệp tải về không khớp.');
    return response.data;
  }

  try {
    return await getBytes();
  } catch (error) {
    // If a valid ticket expired before the authenticated transfer, get one fresh ticket.
    if (!(error instanceof AppError) || error.code !== 'STORAGE_OBJECT_NOT_FOUND' || signal.aborted) throw error;
    return getBytes();
  }
}
