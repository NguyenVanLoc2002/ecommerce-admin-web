export type LoyaltyPermission = 'READ' | 'HISTORY' | 'CATALOG' | 'PUBLISH' | 'HANDOVER'
  | 'CANCEL' | 'RESOLVE' | 'APPROVE' | 'ADJUST';

export interface Program {
  id: string;
  name: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  provinceCodes: string[];
  published: boolean;
  version: number;
}

export interface Reward {
  id: string;
  programId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  points: number;
  availableStock: number;
  customerLimit: number;
  published: boolean;
  version: number;
  program: Program;
}

export type ProgramInput = Pick<Program, 'name' | 'description' | 'startsAt' | 'endsAt' | 'provinceCodes'> & { version?: number };
export type RewardInput = Pick<Reward, 'programId' | 'name' | 'description' | 'imageUrl' | 'points' | 'availableStock' | 'customerLimit'> & { version?: number };
export interface Publication { version: number; published: boolean }
export interface PageInput { page: number; size: number }

export const redemptionStatuses = {
  ACCEPTED: 'Đã tiếp nhận',
  HANDOVER_PENDING: 'Đang bàn giao',
  FULFILLED: 'Khách đã nhận',
  CLAIM_REQUESTED: 'Chờ xử lý khiếu nại',
  REPLACEMENT_PENDING: 'Chờ bàn giao quà thay thế',
  CANCELLED: 'Đã hủy',
  REFUNDED: 'Đã hoàn điểm',
} as const;
export type RedemptionStatus = keyof typeof redemptionStatuses;

export const actionLabels = {
  BEGIN_HANDOVER: 'Bắt đầu bàn giao',
  FULFILL: 'Xác nhận khách nhận quà',
  CANCEL: 'Hủy lượt đổi',
  SHOP_UNABLE: 'Xác nhận không thể đáp ứng',
  REFUND: 'Hoàn điểm',
  EXCEPTIONAL_REFUND: 'Hoàn điểm ngoại lệ',
  REPLACE: 'Gửi quà thay thế',
  FULFILL_REPLACEMENT: 'Xác nhận khách nhận quà thay thế',
  REJECT_CLAIM: 'Từ chối khiếu nại',
  REPLACEMENT_UNABLE: 'Xác nhận không thể thay thế',
  CONFIRM_RESTOCK: 'Xác nhận nhập lại quà',
} as const;
export type RedemptionAction = keyof typeof actionLabels;

export interface Redemption {
  redemptionId: string;
  customerId: string;
  rewardId: string;
  programId: string;
  rewardName: string;
  rewardVersion: number;
  points: number;
  availablePoints: number;
  status: RedemptionStatus;
  acceptedAt: string;
  targetAt: string;
  receivedAt?: string | null;
  reviewRequired: boolean;
  events: RedemptionEvent[];
  delivery?: {
    receiverName: string | null;
    phoneNumber: string | null;
    fullAddress: string | null;
    provinceCode: string | null;
    wardCode: string | null;
  } | null;
  restockPending?: boolean | null;
}

export interface RedemptionEvent {
  action: string;
  actorId: string | null;
  reason: string | null;
  documentRef: string | null;
  occurredAt: string;
  availableBefore: number;
  availableAfter: number;
}

export interface RedemptionListInput extends PageInput {
  customerId?: string;
  status?: RedemptionStatus;
  reviewRequired?: boolean;
}

export interface ActionInput {
  action: RedemptionAction;
  reason: string;
  documentRef: string;
  receivedAt?: string;
  restockConfirmed: boolean;
}

export interface LedgerRow {
  id: number;
  type: string;
  sourceRef: string | null;
  policyVersion: string | null;
  redemptionId: string | null;
  originalDebitId: number | null;
  documentType: string | null;
  documentRef: string | null;
  availableDelta: number;
  qualifyingDelta: number;
  recoveryDelta: number;
  availableBefore: number | null;
  availableAfter: number | null;
  occurredAt: string;
}
