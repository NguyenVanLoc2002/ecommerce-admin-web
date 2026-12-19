import { AppError } from '@/shared/types/api.types';

interface SavedIntent {
  fingerprint: string;
  key: string;
  completedAt: number | null;
}

const PREFIX = 'locen.membership-adjustment.v1:';
const TERMINAL_ERRORS = new Set([
  'VALIDATION_ERROR', 'LOYALTY_INVALID_TRANSITION', 'FORBIDDEN', 'NOT_FOUND', 'CUSTOMER_NOT_FOUND',
]);

export class MembershipIntentError extends Error {}

async function digest(data: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, '0')).join('');
}

function readIntent(storage: Storage, name: string): SavedIntent | null {
  try {
    const raw = storage.getItem(name);
    if (raw === null) return null;
    const value = JSON.parse(raw) as Partial<SavedIntent> | null;
    if (value && typeof value.fingerprint === 'string' && /^[0-9a-f]{64}$/.test(value.fingerprint)
      && typeof value.key === 'string' && /^[0-9a-f-]{36}$/i.test(value.key)
      && (value.completedAt === null || Number.isSafeInteger(value.completedAt))) {
      return { fingerprint: value.fingerprint, key: value.key, completedAt: value.completedAt ?? null };
    }
  } catch {
    // Never ignore an unreadable unresolved command.
  }
  throw new MembershipIntentError('Không đọc được mã yêu cầu trước. Chưa gửi để tránh ghi trùng.');
}

function writeIntent(storage: Storage, name: string, value: SavedIntent) {
  try {
    storage.setItem(name, JSON.stringify(value));
  } catch {
    throw new MembershipIntentError('Không lưu được mã đối soát. Chưa gửi để tránh ghi trùng.');
  }
}

function isTerminal(error: unknown, replay: boolean) {
  if (!(error instanceof AppError)) return false;
  // These two errors are recorded by the server in the authoritative command row.
  // On a replay, denied/not-found may occur before that row can be consulted.
  return replay
    ? error.code === 'VALIDATION_ERROR' || error.code === 'LOYALTY_INVALID_TRANSITION'
    : TERMINAL_ERRORS.has(error.code);
}

export function isMembershipOutcomeUnconfirmed(error: unknown) {
  return !(error instanceof AppError) || !TERMINAL_ERRORS.has(error.code);
}

export async function submitMembershipIntent<T>({
  actorId, customerId, operation, body, openedAt, authorize, send,
}: {
  actorId: string;
  customerId: string;
  operation: string;
  body: unknown;
  openedAt: number;
  authorize?: () => void | Promise<void>;
  send: (key: string) => Promise<T>;
}): Promise<T> {
  // Names and values contain no actor/customer IDs, payloads, evidence or tokens.
  // Server command rows on this contract have no TTL; unknown outcomes are never aged out here.
  if (!navigator.locks || !globalThis.crypto?.subtle || !crypto.randomUUID) {
    throw new MembershipIntentError('Trình duyệt không hỗ trợ bảo vệ giao dịch giữa các tab. Chưa gửi yêu cầu.');
  }
  const scope = await digest([actorId, customerId, operation]);
  const storageKey = PREFIX + scope;
  const fingerprint = await digest([scope, body]);

  return navigator.locks.request(storageKey, { ifAvailable: true }, async (lock) => {
    if (!lock) {
      throw new MembershipIntentError('Một tab khác đang gửi hoặc đối soát yêu cầu này. Hãy đợi rồi thử lại.');
    }
    const storage = window.localStorage;
    const seen = readIntent(storage, storageKey);
    const pending = seen?.completedAt === null ? seen : null;
    if (pending && pending.fingerprint !== fingerprint) {
      throw new MembershipIntentError('Còn yêu cầu chưa rõ kết quả. Hãy nhập lại đúng thông tin cũ để đối soát, không gửi yêu cầu khác.');
    }
    if (seen && seen.completedAt !== null && seen.completedAt >= openedAt && seen.fingerprint === fingerprint) {
      throw new MembershipIntentError('Yêu cầu này đã được xử lý từ tab khác. Hãy đóng hộp thoại và kiểm tra danh sách.');
    }
    await authorize?.();
    const intent = pending ?? { fingerprint, key: crypto.randomUUID(), completedAt: null };
    if (!pending) writeIntent(storage, storageKey, intent);
    let result: T;
    try {
      result = await send(intent.key);
    } catch (error) {
      if (isTerminal(error, !!pending)) {
        try {
          storage.removeItem(storageKey);
        } catch {
          // Retaining a known rejection is safer than issuing a second command.
        }
      } else if (pending && error instanceof AppError && TERMINAL_ERRORS.has(error.code)) {
        throw new MembershipIntentError('Chưa xác nhận được yêu cầu trước vì quyền hoặc dữ liệu đã thay đổi. Mã yêu cầu cũ được giữ để đối soát.');
      }
      throw error;
    }
    try {
      writeIntent(storage, storageKey, { ...intent, completedAt: Date.now() });
    } catch {
      // If local cleanup is blocked, retaining the pending key permits authoritative replay.
    }
    return result;
  });
}
