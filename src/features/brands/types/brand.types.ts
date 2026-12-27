import type {
  PaginationParams,
  EntityId,
  SoftDeleteFilterParams,
  SoftDeletableRecord,
} from '@/shared/types/api.types';
import type { EntityStatus } from '@/shared/types/enums';

export interface Brand extends SoftDeletableRecord {
  writeVersion?: string;
  id: EntityId;
  name: string;
  slug: string;
  logoUrl: string | null;
  logoStorageKey?: string | null;
  description: string | null;
  sortOrder: number | null;
  status: EntityStatus;
  createdAt: string;
}

export interface BrandListParams extends PaginationParams, SoftDeleteFilterParams {
  [key: string]: string | number | boolean | undefined;
  name?: string;
  status?: string;
}

export interface CreateBrandRequest {
  name: string;
  slug: string;
  logoUrl?: string | null;
  logoStorageKey?: string | null;
  description?: string;
}

export interface UpdateBrandRequest {
  writeVersion?: string;
  name?: string;
  slug?: string;
  logoUrl?: string | null;
  logoStorageKey?: string | null;
  description?: string;
  status?: EntityStatus;
}
