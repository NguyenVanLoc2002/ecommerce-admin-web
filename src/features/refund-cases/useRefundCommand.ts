import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { AppError } from '@/shared/types/api.types';
import { useAuthStore } from '@/shared/stores/authStore';
import {
  refundCaseService,
  type RefundAction,
  type RefundCase,
  type RefundCommand,
  type RefundCreate,
} from './refundCaseService';

type Intent =
  | { action: 'create'; body: RefundCreate }
  | { action: RefundAction; caseId: string; body: RefundCommand };
interface Marker {
  key: string;
  hash: string;
  action: Intent['action'];
  revision?: string;
  caseHash?: string;
}
export type CommandResult =
  | { result: 'success'; receipt: RefundCase }
  | { result: 'error'; message: string; uncertain: boolean };

async function digest(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function httpCode(cause: unknown): number | undefined {
  if (axios.isAxiosError(cause)) return cause.response?.status;
  if (cause instanceof AppError) {
    if (
      [
        'CONFLICT',
        'CONCURRENT_MODIFICATION',
        'REFUND_CASE_CONFLICT',
        'REFUND_SETTLEMENT_DUPLICATE',
      ].includes(cause.code)
    )
      return 409;
    if (['FORBIDDEN', 'UNAUTHORIZED', 'NOT_FOUND'].includes(cause.code)) return 403;
    if (
      ['BAD_REQUEST', 'VALIDATION_ERROR', 'INVALID_ARGUMENT', 'INVALID_REQUEST'].includes(
        cause.code,
      )
    )
      return 400;
  }
  return undefined;
}

/**
 * An opaque cross-tab recovery marker preserves exactly one idempotency key + intent digest.
 * No payment ID, account alias, amount, reason, or evidence contents are stored in browser storage.
 * The marker cannot authorize a write; a user must explicitly re-enter the exact command and
 * current server permission still applies on replay. An ambiguous result never triggers a POST.
 */
export function useRefundCommand(actor: string, paymentId: string) {
  const [marker, setMarker] = useState<Marker | null>(null);
  const [storageKey, setStorageKey] = useState<string>();
  const [blocked, setBlocked] = useState(false);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Intent>();
  const canUse = Boolean(
    actor &&
    paymentId &&
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof crypto.randomUUID === 'function' &&
    navigator.locks,
  );

  useEffect(() => {
    let current = true;
    setStorageKey(undefined);
    setMarker(null);
    setBlocked(false);
    setSaved(undefined);
    if (!canUse) return;
    void digest(['locen-f08-command', actor, paymentId])
      .then((key) => {
        if (!current) return;
        try {
          const storage = 'locen-f08-recovery:' + key;
          const existing = localStorage.getItem(storage);
          const parsed: unknown = existing ? JSON.parse(existing) : null;
          if (
            existing &&
            (!parsed ||
              typeof parsed !== 'object' ||
              !('key' in parsed) ||
              typeof parsed.key !== 'string' ||
              !('hash' in parsed) ||
              typeof parsed.hash !== 'string' ||
              !('action' in parsed) ||
              typeof parsed.action !== 'string')
          ) {
            setBlocked(true);
            return;
          }
          setMarker(parsed as Marker | null);
          setStorageKey(storage);
        } catch {
          if (current) setBlocked(true);
        }
      })
      .catch(() => {
        if (current) setBlocked(true);
      });
    return () => {
      current = false;
    };
  }, [actor, paymentId, canUse]);
  useEffect(() => {
    if (!storageKey) return;
    const update = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      try {
        setMarker(event.newValue ? (JSON.parse(event.newValue) as Marker) : null);
      } catch {
        setBlocked(true);
      }
    };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [storageKey]);

  const submit = async (intent: Intent, replay = false): Promise<CommandResult> => {
    if (
      !canUse ||
      !storageKey ||
      blocked ||
      inFlight.current ||
      String(useAuthStore.getState().user?.id ?? '') !== actor
    ) {
      return {
        result: 'error',
        message: 'Không thể khóa yêu cầu an toàn. Hãy kiểm tra phiên và tải lại.',
        uncertain: false,
      };
    }
    inFlight.current = true;
    setBusy(true);
    try {
      return await navigator.locks.request(storageKey, { ifAvailable: true }, async (lock) => {
        if (!lock)
          return {
            result: 'error',
            message: 'Một tab khác đang xử lý khoản thanh toán này.',
            uncertain: false,
          };
        let existing: Marker | null = null;
        try {
          const stored = localStorage.getItem(storageKey);
          existing = stored ? (JSON.parse(stored) as Marker) : null;
        } catch {
          setBlocked(true);
          return {
            result: 'error',
            message: 'Không đọc được khóa phục hồi. Không gửi lệnh.',
            uncertain: false,
          };
        }
        const original =
          replay && existing && intent.action !== 'create'
            ? {
                ...intent,
                body: {
                  ...intent.body,
                  writeVersion: existing.revision ?? intent.body.writeVersion,
                },
              }
            : intent;
        const hash = await digest(original);
        if (existing && (!replay || existing.hash !== hash)) {
          setMarker(existing);
          return {
            result: 'error',
            message:
              'Còn lệnh chưa xác định. Chỉ phục hồi đúng nội dung và khóa ban đầu, không tạo lệnh mới.',
            uncertain: true,
          };
        }
        if (replay && !existing)
          return {
            result: 'error',
            message: 'Không còn lệnh ban đầu để phục hồi. Hãy tải lại.',
            uncertain: false,
          };
        const next: Marker = existing ?? {
          key: crypto.randomUUID(),
          hash,
          action: original.action,
          ...(original.action === 'create'
            ? {}
            : { revision: original.body.writeVersion, caseHash: await digest(original.caseId) }),
        };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          setBlocked(true);
          return {
            result: 'error',
            message: 'Không lưu được khóa phục hồi. Không gửi lệnh.',
            uncertain: false,
          };
        }
        setMarker(next);
        setSaved(original);
        try {
          const receipt =
            original.action === 'create'
              ? await refundCaseService.create(original.body, next.key)
              : await refundCaseService.command(
                  original.caseId,
                  original.action,
                  original.body,
                  next.key,
                );
          if (
            !receipt?.id ||
            !receipt?.writeVersion ||
            receipt.paymentId !== paymentId ||
            (original.action !== 'create' && receipt.id !== original.caseId)
          ) {
            throw new Error('Missing exact receipt');
          }
          try {
            localStorage.removeItem(storageKey);
            setMarker(null);
            setSaved(undefined);
          } catch {
            setBlocked(true);
          } // Known server receipt remains success.
          return { result: 'success', receipt };
        } catch (cause) {
          const status = httpCode(cause);
          // A first, explicitly rejected command did not return a success. Subsequent recovery attempts
          // can encounter new permissions or conflicts; a rejection then does not resolve the original ambiguity.
          if (!existing && (status === 400 || status === 403 || status === 409)) {
            try {
              localStorage.removeItem(storageKey);
              setMarker(null);
              setSaved(undefined);
            } catch {
              setBlocked(true);
            }
            return {
              result: 'error',
              message:
                status === 409
                  ? 'Dữ liệu đã thay đổi hoặc giao dịch trùng. Hãy tải lại và đối chiếu.'
                  : status === 403
                    ? 'Không còn quyền thực hiện thao tác này.'
                    : 'Dữ liệu chưa hợp lệ. Kiểm tra nội dung và hạn mức.',
              uncertain: false,
            };
          }
          return {
            result: 'error',
            message:
              'Chưa xác định kết quả ghi nhận. Giữ khóa cũ; tra cứu lại. Chỉ phục hồi cùng lệnh khi đã đối chiếu.',
            uncertain: true,
          };
        }
      });
    } catch {
      return {
        result: 'error',
        message: 'Không thể xác minh khóa lệnh. Hãy kiểm tra trạng thái trước khi tiếp tục.',
        uncertain: true,
      };
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const matchesCase = async (id: string) => marker?.caseHash === (await digest(id));
  return {
    marker,
    busy,
    saved,
    submit,
    matchesCase,
    ready: Boolean(canUse && storageKey && !blocked),
    blocked,
  };
}
