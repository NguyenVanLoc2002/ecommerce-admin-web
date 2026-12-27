import { isAxiosError } from 'axios';
import { AppError } from '@/shared/types/api.types';
import type { LoyaltyPermission, Program, Redemption, RedemptionAction, RedemptionStatus } from '../types/loyalty.types';
import { actionLabels, redemptionStatuses } from '../types/loyalty.types';

export const idPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export const pointText = (n: number | null | undefined) => n == null ? 'Chưa có dữ liệu' : n.toLocaleString('vi-VN');

export function backendCode(error: unknown) {
  return error instanceof AppError ? error.code : undefined;
}

export function forbidden(error: unknown) {
  return backendCode(error) === 'FORBIDDEN' || (isAxiosError(error) && error.response?.status === 403);
}

export function recordMissing(error: unknown) {
  return backendCode(error) === 'NOT_FOUND' || (isAxiosError(error) && error.response?.status === 404);
}

const errors: Record<string, string> = {
  CONCURRENT_MODIFICATION: 'Dữ liệu đã được cập nhật ở phiên khác. Tải lại và xem phiên bản mới trước khi tiếp tục.',
  VALIDATION_ERROR: 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  LOYALTY_INVALID_TRANSITION: 'Trạng thái hiện tại không còn cho phép thao tác này. Tải lại lượt đổi để đối chiếu.',
  LOYALTY_STOCK_EXHAUSTED: 'Quà đã hết số lượng có thể phân phối.',
  IDEMPOTENCY_REQUEST_IN_PROGRESS: 'Máy chủ chưa xác nhận kết quả. Thử kiểm tra lại đúng yêu cầu này.',
  IDEMPOTENCY_KEY_CONFLICT: 'Không thể đối chiếu mã yêu cầu. Kiểm tra dữ liệu trên máy chủ trước khi thao tác tiếp.',
};
export const loyaltyErrorText = (error: unknown) => error instanceof LoyaltyIntentError
  ? error.message
  : errors[backendCode(error) ?? ''] ?? (forbidden(error) ? errors.FORBIDDEN : 'Chưa xác định được kết quả. Kiểm tra dữ liệu trước khi thao tác tiếp.');

export class LoyaltyIntentError extends Error {}

export function publicationState(program: Program, now = Date.now()) {
  if (!program.published) return 'Chưa công bố';
  if (now < Date.parse(program.startsAt)) return 'Chưa đến kỳ';
  if (now >= Date.parse(program.endsAt)) return 'Đã hết hiệu lực';
  return 'Đang hiệu lực';
}

export function redemptionLabel(status: RedemptionStatus) {
  return Object.prototype.hasOwnProperty.call(redemptionStatuses, status) ? redemptionStatuses[status] : 'Trạng thái chưa được hỗ trợ';
}

const matrix: Record<RedemptionStatus, readonly RedemptionAction[]> = {
  ACCEPTED: ['BEGIN_HANDOVER', 'FULFILL', 'CANCEL', 'SHOP_UNABLE'],
  HANDOVER_PENDING: ['FULFILL', 'SHOP_UNABLE'],
  FULFILLED: ['EXCEPTIONAL_REFUND'],
  CLAIM_REQUESTED: ['REFUND', 'EXCEPTIONAL_REFUND', 'REPLACE', 'REJECT_CLAIM'],
  REPLACEMENT_PENDING: ['FULFILL_REPLACEMENT', 'REPLACEMENT_UNABLE'],
  CANCELLED: [],
  REFUNDED: [],
};

const actionPermissions: Record<RedemptionAction, LoyaltyPermission> = {
  BEGIN_HANDOVER: 'HANDOVER', FULFILL: 'HANDOVER', FULFILL_REPLACEMENT: 'HANDOVER', CONFIRM_RESTOCK: 'HANDOVER',
  CANCEL: 'CANCEL', SHOP_UNABLE: 'RESOLVE', REFUND: 'RESOLVE', REPLACE: 'RESOLVE',
  REJECT_CLAIM: 'RESOLVE', REPLACEMENT_UNABLE: 'RESOLVE', EXCEPTIONAL_REFUND: 'APPROVE',
};

export function hasLoyaltyPermission(permissions: unknown, permission: LoyaltyPermission): boolean {
  return Array.isArray(permissions) && permissions.includes('READ') && permissions.includes(permission);
}

export function canPerformAction(permissions: unknown, action: RedemptionAction): boolean {
  return hasLoyaltyPermission(permissions, actionPermissions[action]);
}

export function allowedActions(redemption: Redemption, permissions: unknown): RedemptionAction[] {
  // READ alone is not a mutation grant. Commands recheck current authorization server-side.
  const transitions = Object.prototype.hasOwnProperty.call(matrix, redemption.status) ? matrix[redemption.status] : [];
  const options = transitions.filter((action) => canPerformAction(permissions, action));
  if (redemption.restockPending === true && (redemption.status === 'CANCELLED' || redemption.status === 'REFUNDED')
      && canPerformAction(permissions, 'CONFIRM_RESTOCK')) {
    options.push('CONFIRM_RESTOCK');
  }
  return options;
}

export const requiresReceipt = (action: RedemptionAction) => action === 'FULFILL' || action === 'FULFILL_REPLACEMENT';
export const allowsRestock = (action: RedemptionAction) =>
  (['CANCEL', 'SHOP_UNABLE', 'REFUND', 'EXCEPTIONAL_REFUND', 'REPLACE', 'REPLACEMENT_UNABLE'] as readonly RedemptionAction[]).includes(action);

const events: Record<string, string> = {
  ...actionLabels,
  ACCEPTED: 'Tiếp nhận lượt đổi',
  CLAIM_DEFECTIVE: 'Khiếu nại quà lỗi',
  CLAIM_DAMAGED: 'Khiếu nại quà hỏng',
  CLAIM_WRONG_ITEM: 'Khiếu nại giao sai quà',
  CLAIM_FULFILLMENT_ERROR: 'Khiếu nại lỗi bàn giao',
};
export const eventLabel = (action: string) => Object.prototype.hasOwnProperty.call(events, action) ? events[action] : action;

// datetime-local is explicitly labelled Vietnam time, irrespective of the browser's zone.
export const asVietnamInput = (iso?: string | null) => {
  if (!iso) return '';
  const timestamp = Date.parse(iso);
  return Number.isFinite(timestamp) ? new Date(timestamp + 7 * 3600_000).toISOString().slice(0, 23) : '';
};
export const fromVietnamInput = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value)) return undefined;
  const timestamp = Date.parse(value + '+07:00');
  if (!Number.isFinite(timestamp)) return undefined;
  const iso = new Date(timestamp).toISOString();
  return asVietnamInput(iso).startsWith(value) ? iso : undefined;
};

export const validInteger = (value: string, minimum: number) =>
  /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= minimum;
