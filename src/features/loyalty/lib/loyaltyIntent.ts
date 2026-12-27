import { isAxiosError } from 'axios';
import { backendCode, LoyaltyIntentError } from './loyaltyModel';

type Journal = { hash: string; key: string; completedAt?: number; recovery?: unknown };

const retryable = (error: unknown) => {
  const code = backendCode(error);
  if (!code) {
    return !isAxiosError(error) || !error.response || error.response.status >= 500 || error.response.status === 403;
  }
  return ![
    'VALIDATION_ERROR', 'CONCURRENT_MODIFICATION', 'LOYALTY_INVALID_TRANSITION', 'LOYALTY_STOCK_EXHAUSTED',
    'NOT_FOUND', 'CUSTOMER_NOT_FOUND', 'IDEMPOTENCY_KEY_REQUIRED', 'IDEMPOTENCY_KEY_TOO_LONG',
  ].includes(code);
};

async function digest(value: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

function readRecord(storageKey: string): Journal | undefined {
  const raw = window.localStorage.getItem(storageKey);
  if (raw == null) return undefined;
  const record: unknown = JSON.parse(raw);
  if (typeof record === 'object' && record !== null && 'hash' in record && typeof record.hash === 'string'
    && 'key' in record && typeof record.key === 'string') {
    return {
      hash: record.hash,
      key: record.key,
      completedAt: 'completedAt' in record && typeof record.completedAt === 'number' ? record.completedAt : undefined,
      recovery: 'recovery' in record ? record.recovery : undefined,
    };
  }
  throw new LoyaltyIntentError('Không đọc được mã yêu cầu đang đối chiếu. Chưa gửi thao tác mới.');
}

// Persist only opaque digests and a replay key, not PII or evidence. Use the same
// request body and Idempotency-Key for a retry, including after a reload.
export async function sendLoyaltyIntent<T>(
  session: string, operation: string, payload: unknown, request: (key: string) => Promise<T>,
  safeRecovery?: unknown,
): Promise<T> {
  if (!session || !navigator.locks?.request || !globalThis.crypto?.subtle || !globalThis.crypto.randomUUID) {
    throw new LoyaltyIntentError('Không thể giữ mã chống ghi trùng trong phiên này. Hãy mở trang HTTPS và đăng nhập lại.');
  }
  const storageKey = 'locen.loyalty.intent.' + await digest(JSON.stringify([session, operation]));
  const hash = await digest(JSON.stringify(payload));
  return navigator.locks.request(storageKey, { ifAvailable: true }, async (lock) => {
    if (!lock) throw new LoyaltyIntentError('Một tab khác đang gửi thao tác này. Kiểm tra kết quả trước khi thử lại.');
    let previous: Journal | undefined;
    let key: string;
    try {
      previous = readRecord(storageKey);
      if (previous && !previous.completedAt && previous.hash !== hash) {
        throw new LoyaltyIntentError('Yêu cầu trước chưa rõ kết quả. Khôi phục đúng nội dung đã gửi để kiểm tra lại.');
      }
      if (previous?.completedAt && previous.hash === hash && Date.now() - previous.completedAt <= 60_000) {
        throw new LoyaltyIntentError('Yêu cầu này vừa được xác nhận. Tải lại để xem kết quả.');
      }
      key = previous && !previous.completedAt ? previous.key : crypto.randomUUID();
      window.localStorage.setItem(storageKey, JSON.stringify({ hash, key, recovery: safeRecovery }));
    } catch (error) {
      if (error instanceof LoyaltyIntentError) throw error;
      throw new LoyaltyIntentError('Bộ nhớ trình duyệt không giữ được mã chống ghi trùng. Chưa gửi yêu cầu.');
    }
    let result: T;
    try {
      result = await request(key);
    } catch (error) {
      if (!retryable(error)) {
        try { window.localStorage.removeItem(storageKey); } catch { /* preserve the journal */ }
      }
      throw error;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ hash, key, completedAt: Date.now() }));
    } catch { /* a confirmed receipt must still be shown; old key can only replay */ }
    return result;
  });
}

/** Read only opaque command coordinates, never reason, credentials or evidence. */
export async function readLoyaltyPendingRecovery(actor: string, operation: string): Promise<unknown> {
  if (!actor || !globalThis.crypto?.subtle) return undefined;
  const storageKey = 'locen.loyalty.intent.' + await digest(JSON.stringify([actor, operation]));
  const record = readRecord(storageKey);
  return record && !record.completedAt ? record.recovery : undefined;
}
