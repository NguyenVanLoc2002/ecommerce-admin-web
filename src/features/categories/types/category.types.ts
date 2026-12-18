import type { ReturnPolicy } from '@/shared/types/returnPolicy';
import type {
  PaginationParams,
  EntityId,
  SoftDeleteFilterParams,
  SoftDeletableRecord,
} from '@/shared/types/api.types';
import type { EntityStatus } from '@/shared/types/enums';

export interface Category extends SoftDeletableRecord {
  writeVersion?: string;
  returnPolicy?: ReturnPolicy | null;
  id: EntityId;
  parentId: EntityId | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  imageStorageKey?: string | null;
  status: EntityStatus;
  sortOrder: number | null;
  createdAt: string;
}

export interface CategoryListParams extends PaginationParams, SoftDeleteFilterParams {
  [key: string]: string | number | boolean | undefined;
  name?: string;
  slug?: string;
  parentId?: EntityId;
  status?: string;
}

export interface CreateCategoryRequest {
  returnPolicy?: ReturnPolicy;
  parentId?: EntityId | null;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string | null;
  imageStorageKey?: string | null;
  sortOrder?: number | null;
}

export interface UpdateCategoryRequest {
  returnPolicy?: ReturnPolicy;
  writeVersion?: string;
  parentId?: EntityId | null;
  name?: string;
  slug?: string;
  description?: string;
  imageUrl?: string | null;
  imageStorageKey?: string | null;
  status?: EntityStatus;
  sortOrder?: number | null;
}
