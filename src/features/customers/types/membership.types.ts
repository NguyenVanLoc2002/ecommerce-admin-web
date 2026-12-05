export const membershipTierLabels = {
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  DIAMOND: 'Kim cương',
} as const;

export type MembershipTier = keyof typeof membershipTierLabels;

export interface MembershipProgress {
  availablePoints: number;
  qualifyingPoints: number;
  tier: MembershipTier;
  nextTier: MembershipTier | null;
  pointsToNextTier: number;
  progressPercent: number;
}

export const ledgerTypeLabels = {
  ORDER_COMPLETED: 'Order earnings',
  REFUND_SETTLED: 'Order refund',
  RECONCILIATION_REQUIRED: 'Reconciliation required',
  REDEMPTION_DEBIT: 'Points spent',
  REDEMPTION_REVERSAL: 'Redemption reversal',
  MANUAL_ADJUSTMENT: 'Manual adjustment',
} as const;

export interface MembershipLedgerParams {
  type?: keyof typeof ledgerTypeLabels;
  from?: string;
  to?: string;
  documentRef?: string;
  page: number;
  size: number;
}

export interface MembershipLedgerEntry {
  id: number;
  type: string;
  sourceRef: string;
  policyVersion: string;
  orderId: string | null;
  redemptionId: string | null;
  originalDebitId: number | null;
  documentType: string | null;
  documentRef: string | null;
  availableDelta: number;
  qualifyingDelta: number;
  recoveryDelta: number;
  availableBefore: number | null;
  availableAfter: number | null;
  tierBefore: MembershipTier | null;
  tierAfter: MembershipTier | null;
  actor: string | null;
  reason: string | null;
  occurredAt: string;
}

export interface AdjustmentEvidence {
  reason: string;
  documentRef: string;
}

export interface AdjustmentInput extends AdjustmentEvidence {
  availableDelta: number;
  qualifyingDelta: number;
}

export interface MembershipAdjustment extends AdjustmentInput {
  id: string;
  customerId: string;
  status: 'PENDING' | 'APPROVED';
  requestedBy: string;
  approvedBy?: string | null;
}

export interface MembershipRedemption {
  redemptionId: string;
  customerId: string;
  rewardName: string;
  points: number;
  status: string;
  acceptedAt: string;
}
