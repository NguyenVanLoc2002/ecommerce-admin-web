import type {
  EntityId,
  PaginationParams,
  SoftDeleteFilterParams,
  SoftDeletableRecord,
} from '@/shared/types/api.types';
import type { ReviewStatus } from '@/shared/types/enums';

export type ReviewMediaPreview = {
  assetId: EntityId;
  thumbnailUrl: string;
};

export type ReviewMedia = {
  assetId: EntityId;
  type: 'IMAGE' | 'VIDEO';
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
  position: number;
  url: string;
  thumbnailUrl?: string | null;
  posterUrl?: string | null;
  durationMillis?: number;
};

export type ReviewPermissions = {
  active: boolean;
  permissions: Array<{ code: string; allowed: boolean }>;
};

export interface Review extends SoftDeletableRecord {
  id: EntityId;
  customerId: EntityId;
  customerName: string;
  productId: EntityId;
  productName: string;
  variantId: EntityId;
  variantName: string | null;
  sku: string | null;
  orderItemId: EntityId;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  adminNote: string | null;
  moderatedAt: string | null;
  moderatedBy: string | null;
  createdAt: string;
  updatedAt: string | null;
  mediaCount?: number;
  mediaPreview?: ReviewMediaPreview | null;
  media?: ReviewMedia[] | null;
}

export interface ReviewListParams extends PaginationParams, SoftDeleteFilterParams {
  status?: ReviewStatus;
  productId?: EntityId;
  customerId?: EntityId;
  minRating?: number;
  maxRating?: number;
}

export const ModerationAction = {
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type ModerationAction = (typeof ModerationAction)[keyof typeof ModerationAction];

export interface UpdateReviewStatusRequest {
  status: Exclude<ReviewStatus, 'PENDING'>;
  adminNote?: string | null;
}
