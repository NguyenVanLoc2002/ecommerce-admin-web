import type { InventoryStockParams } from './inventory.types';

export type InventoryExportFilter = Omit<InventoryStockParams, 'page' | 'size' | 'sort'>;

export type InventoryExportRequest =
  | { mode: 'TEMPLATE' | 'ALL' }
  | { mode: 'FILTERED'; filter: InventoryExportFilter }
  | { mode: 'SELECTED'; inventoryIds: string[] };

export interface InventoryWorkbook {
  blob: Blob;
  filename: string;
}

export interface InventoryExport extends InventoryWorkbook {
  rowCount: number | null;
  warehouseCount: number | null;
}

export interface InventoryPermissions {
  active: boolean;
  permissions: { code: string; allowed: boolean }[];
}

export interface InventoryCountSummary {
  rows: number;
  increases: number;
  decreases: number;
  unchanged: number;
  errors: number;
  beforeOnHand: number;
  afterOnHand: number;
  reserved: number;
  beforeAvailable: number;
  afterAvailable: number;
}

export interface InventoryCountJob {
  batchId: string;
  previewToken: string;
  status: 'QUEUED' | 'READY' | 'INVALID' | 'COMMITTED' | 'CONFLICT' | 'FAILED';
  summary?: InventoryCountSummary;
  failureCode?: string;
}

interface StockBalance {
  onHand: number;
  reserved: number;
  available: number;
}

export interface InventoryCountLine {
  source: {
    row: number;
    warehouseCode?: string;
    sku?: string;
    countedOnHand?: number;
    reason?: string;
  };
  before?: StockBalance;
  after?: StockBalance;
  delta?: number;
  errors: { column: string; code: string }[];
}
