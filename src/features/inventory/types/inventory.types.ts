import type {
  PaginationParams,
  EntityId,
  SoftDeleteFilterParams,
  SoftDeletableRecord,
} from '@/shared/types/api.types';
import type { StockMovementType, EntityStatus } from '@/shared/types/enums';

// ─── Warehouse ────────────────────────────────────────────────────────────────

export interface Warehouse extends SoftDeletableRecord {
  id: EntityId;
  name: string;
  code: string;
  location: string | null;
  pickupAddress: string | null;
  pickupShortAddress: string | null;
  pickupContactName: string | null;
  pickupContactPhone: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseListParams extends SoftDeleteFilterParams {
  status?: EntityStatus;
}

export interface CreateWarehouseRequest {
  name: string;
  code: string;
  location?: string;
  pickupAddress?: string;
  pickupShortAddress?: string;
  pickupContactName?: string;
  pickupContactPhone?: string;
  pickupLat?: number;
  pickupLng?: number;
}

export interface UpdateWarehouseRequest {
  name?: string;
  location?: string;
  pickupAddress?: string;
  pickupShortAddress?: string;
  pickupContactName?: string;
  pickupContactPhone?: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  pickupCoordinatesVerified?: true;
  status?: EntityStatus;
}

// ─── Inventory Stock ──────────────────────────────────────────────────────────

export interface InventoryStock {
  id: EntityId;
  warehouseId: EntityId;
  warehouseName: string;
  variantId: EntityId;
  sku: string;
  variantName: string;
  productId: EntityId;
  productName: string;
  version?: number;
  onHand: number;
  reserved: number;
  available: number;
  updatedAt: string;
}

export interface InventoryStockParams extends PaginationParams {
  variantId?: EntityId;
  keyword?: string;
  warehouseId?: EntityId;
  productId?: EntityId;
  sku?: string;
  variantStatus?: string;
  outOfStock?: boolean;
  lowStock?: boolean;
  lowStockThreshold?: number;
}

export interface AdjustStockRequest {
  warehouseId: EntityId;
  variantId: EntityId;
  quantity: number;
  movementType: Extract<StockMovementType, 'ADJUST' | 'IMPORT' | 'EXPORT' | 'RETURN'>;
  note?: string;
  expectedVersion?: number;
}

// ─── Stock Movement ───────────────────────────────────────────────────────────

export interface StockMovement {
  id: EntityId;
  warehouseId: EntityId;
  warehouseName: string;
  variantId: EntityId;
  sku: string;
  variantName: string;
  movementType: string;
  quantity: number | null;
  note: string | null;
  referenceType: string | null;
  referenceId: EntityId | null;
  beforeOnHand: number | null;
  beforeReserved: number | null;
  beforeAvailable: number | null;
  afterOnHand: number | null;
  afterReserved: number | null;
  afterAvailable: number | null;
  createdAt: string;
  createdBy: string;
}

export interface StockMovementParams extends PaginationParams {
  variantId?: EntityId;
  warehouseId?: EntityId;
  movementType?: StockMovementType;
}

// ─── Reservation ──────────────────────────────────────────────────────────────

export const ReservationStatus = {
  ACTIVE: 'ACTIVE',
  RELEASED: 'RELEASED',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
} as const;
export type ReservationStatus = (typeof ReservationStatus)[keyof typeof ReservationStatus];

export interface Reservation {
  id: EntityId;
  orderId: EntityId | null;
  orderCode: string | null;
  variantId: EntityId;
  variantSku: string | null;
  variantName: string | null;
  warehouseId: EntityId | null;
  warehouseName: string | null;
  quantity: number;
  status: ReservationStatus;
  expiresAt: string | null;
  createdAt: string;
}

export interface ReservationAccess {
  global: boolean;
  warehouseIds: string[];
}

export interface ReservationParams extends PaginationParams {
  orderId?: EntityId;
  variantId?: EntityId;
  warehouseId?: EntityId;
  status?: string;
}
