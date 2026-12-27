import { AppError } from '@/shared/types/api.types';
import type { AdjustStockRequest } from '../types/inventory.types';
import { isStockTransactionOutcomeUnknown } from './setStockFormError';

interface Intent {
  fingerprint: string;
  key: string;
  version: number;
  createdAt: number;
}

interface IntentIdentity {
  storageKey: string;
  fingerprint: string;
}

type VersionedRequest = AdjustStockRequest & { expectedVersion: number };

export class StockIntentError extends Error {
  constructor(message: string, readonly canReconcile = false) {
    super(message);
  }
}

const PREFIX = 'locen.stock-pending.v1:';
// Deliberately shorter than the backend's default replay window. Do not
// silently recreate an expired request: the original write may have settled.
const MAX_RETRY_AGE = 15 * 60 * 1000;

async function digest(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function identifyStockIntent(actor: string, request: AdjustStockRequest): Promise<IntentIdentity> {
  const target = await digest([actor, request.warehouseId, request.variantId]);
  const fingerprint = await digest([target, request.movementType, request.quantity, request.note ?? '']);
  return { storageKey: `${PREFIX}${target}`, fingerprint };
}

function readIntent(storage: Storage, storageKey: string): Intent | undefined {
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return undefined;
    const value: Partial<Intent> = JSON.parse(raw) as Partial<Intent>;
    if (typeof value.fingerprint === 'string' && typeof value.key === 'string' &&
        Number.isSafeInteger(value.version) && typeof value.createdAt === 'number') {
      return value as Intent;
    }
  } catch {
    // Do not bypass a prior unknown transaction if its record cannot be read.
  }
  throw new StockIntentError('Không thể đọc yêu cầu đang chờ đối soát. Chưa gửi giao dịch mới.');
}

export function stockIntentDisposition(
  storage: Storage,
  identity: IntentIdentity,
  now: number,
): 'replay' | 'new' {
  const saved = readIntent(storage, identity.storageKey);
  if (!saved) return 'new';
  if (now - saved.createdAt > MAX_RETRY_AGE || now < saved.createdAt) {
    throw new StockIntentError('Yêu cầu cũ đã quá thời gian thử lại an toàn. Hãy đối chiếu lịch sử biến động trước khi gửi yêu cầu khác.', true);
  }
  if (saved.fingerprint !== identity.fingerprint) {
    throw new StockIntentError('Kho và SKU này có yêu cầu chưa rõ kết quả. Nhập lại đúng thao tác, số lượng và lý do ban đầu để kiểm tra, hoặc đối chiếu lịch sử biến động.');
  }
  return 'replay';
}

export function acknowledgeReconciledStockIntent(storage: Storage, identity: IntentIdentity, now: number) {
  const saved = readIntent(storage, identity.storageKey);
  if (!saved) return;
  if (now - saved.createdAt <= MAX_RETRY_AGE) {
    throw new StockIntentError('Yêu cầu trước vẫn còn trong thời gian kiểm tra. Không bỏ mã giao dịch.');
  }
  storage.removeItem(identity.storageKey);
}

function retireStockIntentAfterKnownOutcome(storage: Storage, storageKey: string) {
  try {
    storage.removeItem(storageKey);
  } catch {
    // The server result is authoritative. If local cleanup was blocked,
    // retaining the old key is safer than claiming the stock write failed.
  }
}

export async function submitStockIntent<T>({
  storage, identity, request, now, makeKey, send,
}: {
  storage: Storage;
  identity: IntentIdentity;
  request: VersionedRequest;
  now: number;
  makeKey: () => string;
  send: (request: VersionedRequest, key: string) => Promise<T>;
}): Promise<T> {
  const replay = stockIntentDisposition(storage, identity, now) === 'replay';
  const saved = readIntent(storage, identity.storageKey);
  const intent = saved ?? {
    fingerprint: identity.fingerprint,
    key: makeKey(),
    version: request.expectedVersion,
    createdAt: now,
  };
  if (!saved) {
    try {
      // Only opaque identifiers and the expected version are persisted.
      // Authentication, the mutation payload and reason stay in memory.
      storage.setItem(identity.storageKey, JSON.stringify(intent));
    } catch {
      throw new StockIntentError('Không thể lưu mã kiểm tra giao dịch. Chưa gửi yêu cầu để tránh ghi trùng.');
    }
  }

  let result: T;
  try {
    result = await send({ ...request, expectedVersion: intent.version }, intent.key);
  } catch (error) {
    // If permission is revoked or replay is unavailable after a lost response,
    // the failure of this retry does not disprove an earlier successful write.
    const terminalNewFailure =
      !replay && error instanceof AppError && !isStockTransactionOutcomeUnknown(error) &&
      !['IDEMPOTENCY_REQUEST_IN_PROGRESS', 'IDEMPOTENCY_REPLAY_NOT_AVAILABLE', 'IDEMPOTENCY_KEY_CONFLICT'].includes(error.code);
    const terminalVersionConflict = error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION';
    if (terminalNewFailure || terminalVersionConflict) retireStockIntentAfterKnownOutcome(storage, identity.storageKey);
    throw error;
  }
  retireStockIntentAfterKnownOutcome(storage, identity.storageKey);
  return result;
}

export async function withStockIntentLock<T>(identity: IntentIdentity, run: () => Promise<T>) {
  if (!navigator.locks) {
    throw new StockIntentError('Trình duyệt không hỗ trợ khóa giao dịch tồn giữa các tab. Chưa gửi yêu cầu.');
  }
  return navigator.locks.request(identity.storageKey, { ifAvailable: true }, (lock) => {
    if (!lock) throw new StockIntentError('Một tab khác đang kiểm tra giao dịch cho kho và SKU này. Hãy chờ rồi thử lại.');
    return run();
  });
}
