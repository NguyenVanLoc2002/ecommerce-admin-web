import type { MembershipProgress } from './membership.types';

import type {
  EntityId,
  PaginationParams,
  SoftDeleteFilterParams,
  SoftDeletableRecord,
} from '@/shared/types/api.types';

export const CustomerStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  LOCKED: 'LOCKED',
} as const;

export type CustomerStatus = (typeof CustomerStatus)[keyof typeof CustomerStatus];

export const CustomerGender = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
  OTHER: 'OTHER',
} as const;

export type CustomerGender = (typeof CustomerGender)[keyof typeof CustomerGender];

export interface AdminCustomer extends SoftDeletableRecord {
  writeVersion?: string;
  id: EntityId;
  userId: EntityId;
  email: string;
  firstName: string;
  lastName: string | null;
  phoneNumber: string | null;
  status: CustomerStatus;
  gender: CustomerGender | null;
  birthDate: string | null;
  avatarUrl: string | null;
  avatarStorageKey?: string | null;
  loyaltyPoints: number;
  membership?: MembershipProgress | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddress {
  id: EntityId;
  receiverName: string;
  phoneNumber: string;
  streetAddress: string;
  ward?: string;
  district?: string;
  provinceCode?: string;
  wardCode?: string;
  city: string;
  postalCode?: string;
  addressType: 'SHIPPING' | 'BILLING' | 'BOTH';
  isDefault: boolean;
  default: boolean;
  label?: string;
  fullAddress: string;
  createdAt: string;
}

export interface CustomerPurchaseSummary {
  customerId: EntityId;
  period: { type: 'LIFETIME'; asOf: string; timeZone: string };
  currency: 'VND';
  ordersCreated: number;
  successfulPurchases: number;
  lastPurchaseAt: string | null;
  netCollected: number;
  reconciliation: {
    status: 'CLEAR' | 'PENDING';
    ordersAwaitingCodCollection: number;
    codAwaitingCollectionAmount: number;
    pendingRefundAmount: number;
    cancelledUnrefundedAmount: number;
    unverifiedOrderCount: number;
  };
}

export interface AdminCustomerFilter extends PaginationParams, SoftDeleteFilterParams {
  keyword?: string;
  email?: string;
  phoneNumber?: string;
  status?: CustomerStatus;
  gender?: CustomerGender;
  minLoyaltyPoints?: number;
  maxLoyaltyPoints?: number;
  dateFrom?: string;
  dateTo?: string;
}

export interface UpdateCustomerRequest {
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  gender?: CustomerGender;
  birthDate?: string;
  avatarUrl?: string;
  avatarStorageKey?: string;
}

export interface UpdateCustomerStatusRequest {
  writeVersion?: string;
  status: CustomerStatus;
}
