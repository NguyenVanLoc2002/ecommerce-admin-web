import type { EntityId, PaginatedResponse } from '@/shared/types/api.types';

export const CUSTOMER_SEGMENTS = [
  'NO_PURCHASE',
  'NEW_CUSTOMER',
  'FREQUENT',
  'ACTIVE',
  'AT_RISK',
  'DORMANT',
] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

type SegmentReason =
  | 'NO_CONFIRMED_PURCHASE'
  | 'FIRST_PURCHASE_RECENT'
  | 'FREQUENCY_AND_RECENCY_MET'
  | 'RECENT_PURCHASE'
  | 'PURCHASE_OUTSIDE_ACTIVE_WINDOW'
  | 'PURCHASE_OUTSIDE_RECENT_WINDOW';

export type AnalyticsDataStatus =
  | 'COMPLETE'
  | 'PENDING_RECONCILIATION'
  | 'OBSERVATION_IN_PROGRESS'
  | 'NO_ELIGIBLE_CUSTOMERS'
  | 'DATA_UNAVAILABLE';

interface AnalyticsMetadata {
  calculatedAt: string;
  timeZone: string;
  policyVersion: string;
  currency: 'VND';
}

export interface SegmentCustomer {
  customerId: EntityId;
  segment: CustomerSegment;
  reason: SegmentReason;
  labels: 'HIGH_VALUE'[];
  successfulPurchasesLifetime: number;
  lastPurchaseAt: string | null;
  daysSinceLastPurchase: number | null;
  netCollectedLifetime: number;
  successfulPurchasesInWindow: number;
  netCollectedInWindow: number;
  dataStatus: AnalyticsDataStatus;
}

export interface CustomerSegmentPage {
  metadata: AnalyticsMetadata;
  windowStart: string;
  thresholds: {
    newCustomerDays: number;
    activeDays: number;
    purchaseWindowDays: number;
    frequentPurchases: number;
    highValueVnd: number;
  };
  customers: PaginatedResponse<SegmentCustomer>;
}

export const COHORT_PERIODS = ['MONTH', 'QUARTER', 'CUSTOM'] as const;
type CohortPeriod = (typeof COHORT_PERIODS)[number];

export interface RepeatPurchaseFilter {
  period: CohortPeriod;
  from: string;
  to?: string;
}

interface AnalyticsRate {
  numerator: number | null;
  denominator: number | null;
  ratePercent: number | null;
  dataStatus: AnalyticsDataStatus;
}

export interface RepeatPurchaseRate extends AnalyticsRate {
  numerator: number;
  denominator: number;
  observing: number;
}

export interface RepeatPurchaseReport {
  metadata: AnalyticsMetadata;
  period: { type: CohortPeriod; from: string; to: string };
  observationDays: number;
  total: RepeatPurchaseRate;
  cohorts: { month: string; result: RepeatPurchaseRate }[];
}

export interface OfferUsageRequest {
  programId: EntityId;
  cohort?: RepeatPurchaseFilter;
}

export interface OfferUsageReport extends AnalyticsRate {
  metadata: AnalyticsMetadata;
  programId: EntityId;
  observationDays: number;
}
