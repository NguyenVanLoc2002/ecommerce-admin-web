import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { StockOperationModal } from '../components/StockOperationModal';
import { InventoryFiltersDrawer } from '../components/InventoryFiltersDrawer';
import { InventoryStockTable } from '../components/InventoryStockTable';
import { InventoryCountModal } from '../components/InventoryCountModal';
import { InventoryExportModal } from '../components/InventoryExportModal';
import { StockMovementsTable } from '../components/StockMovementsTable';
import { useAdjustStock } from '../hooks/useAdjustStock';
import { useInventoryStock } from '../hooks/useInventoryStock';
import { useInventoryExcelAccess } from '../hooks/useInventoryExcelAccess';
import { useStockMovements } from '../hooks/useStockMovements';
import { useWarehouseOptions } from '../hooks/useWarehouseOptions';
import { inventoryStockFilter } from '../services/inventoryService';
import { identifyStockIntent, StockIntentError, submitStockIntent, withStockIntentLock } from '../utils/stockIntent';
import type {
  InventoryStock,
  InventoryStockParams,
  StockMovementParams,
  AdjustStockRequest,
} from '../types/inventory.types';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { toast } from '@/shared/stores/uiStore';
import { cn } from '@/shared/utils/cn';

type ActiveTab = 'stock' | 'movements';

const DEFAULT_STOCK_FILTERS: InventoryStockParams = {
  page: 0,
  size: 20,
  sort: 'updatedAt,desc',
  variantId: undefined,
  warehouseId: undefined,
  productId: undefined,
  sku: undefined,
  keyword: undefined,
  variantStatus: undefined,
  outOfStock: undefined,
  lowStock: undefined,
  lowStockThreshold: undefined,
};

const DEFAULT_MOVEMENT_FILTERS: StockMovementParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  variantId: undefined,
  warehouseId: undefined,
  movementType: undefined,
};

export function StockPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: ActiveTab = searchParams.get('tab') === 'movements' ? 'movements' : 'stock';
  const countBatch = searchParams.get('countBatch');
  const [countOpen, setCountOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [operation, setOperation] = useState<'import' | 'adjust'>();
  const [stockFiltersOpen, setStockFiltersOpen] = useState(false);
  const [stockContext, setStockContext] = useState<InventoryStock | undefined>();
  const transactionInFlight = useRef(false);
  const { actor, canExport, canImport, accessError, checkingAccess, refreshAccess } = useInventoryExcelAccess(
    true,
  );
  const canWrite = canImport;

  useEffect(() => {
    setSelectedIds(new Set());
    setExportOpen(false);
  }, [actor, canExport]);

  const updateCountBatch = useCallback(
    (batchId: string | null) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (batchId) next.set('countBatch', batchId);
          else next.delete('countBatch');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const closeCount = useCallback(() => {
    setCountOpen(false);
    if (countBatch !== null) updateCountBatch(null);
  }, [countBatch, updateCountBatch]);

  const closeExport = useCallback(() => setExportOpen(false), []);
  const openExportFromCount = () => {
    closeCount();
    setExportOpen(true);
  };

  const setSelected = (ids: string[], selected: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const [stockFilters, setStockFilters, resetStockFilters] = useTableFilters<InventoryStockParams>(
    DEFAULT_STOCK_FILTERS,
    {
      namespace: 'stock',
      booleanKeys: ['outOfStock', 'lowStock'],
      numberKeys: ['lowStockThreshold'],
    },
  );
  const [movementFilters, setMovementFilters, resetMovementFilters] = useTableFilters<StockMovementParams>(
    DEFAULT_MOVEMENT_FILTERS,
    {
      namespace: 'movements',
    },
  );

  const showTab = (tab: ActiveTab, stock?: InventoryStock) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', tab);
      if (stock) {
        next.set('movements.variantId', stock.variantId);
        next.set('movements.warehouseId', stock.warehouseId);
        next.set('movements.page', '0');
        next.delete('movements.movementType');
      }
      return next;
    });
  };

  const debouncedKeyword = useDebounce(stockFilters.keyword ?? '', 300);
  const stockQueryParams: InventoryStockParams = {
    ...stockFilters,
    keyword: debouncedKeyword || undefined,
  };
  const exportFilter = inventoryStockFilter(stockFilters);
  const stockActiveFilterCount = Object.keys(exportFilter).length;

  const {
    data: stockData,
    isLoading: stockLoading,
    isError: stockError,
    refetch: refetchStock,
  } = useInventoryStock(stockQueryParams);
  const {
    data: movementsData,
    isLoading: movementsLoading,
    isError: movementsError,
    refetch: refetchMovements,
  } = useStockMovements(movementFilters, activeTab === 'movements');
  const { data: warehouseData } = useWarehouseOptions();
  const adjustStock = useAdjustStock();

  const warehouses = warehouseData ?? [];

  const closeOperation = () => {
    if (!transactionInFlight.current) {
      setOperation(undefined);
      setStockContext(undefined);
    }
  };

  const openImport = (stock?: InventoryStock) => {
    setStockContext(stock);
    setOperation('import');
  };

  const openAdjust = (stock?: InventoryStock) => {
    setStockContext(stock);
    setOperation('adjust');
  };

  const recordTransaction = async (request: AdjustStockRequest & { expectedVersion: number }) => {
    if (!canWrite || !actor || transactionInFlight.current) {
      throw new StockIntentError('Chưa thể gửi yêu cầu. Kiểm tra quyền tồn kho hoặc chờ giao dịch đang chạy.');
    }
    transactionInFlight.current = true;
    try {
      const identity = await identifyStockIntent(actor, request);
      await withStockIntentLock(identity, () => submitStockIntent({
        storage: window.localStorage,
        identity,
        request,
        now: Date.now(),
        makeKey: () => crypto.randomUUID(),
        send: (body, key) => adjustStock.mutateAsync({ body, key }),
      }));
    } finally {
      transactionInFlight.current = false;
    }
    toast.success(request.movementType === 'IMPORT' ? 'Đã xác nhận nhập kho.' : 'Đã xác nhận điều chỉnh tồn kho.');
    closeOperation();
  };

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: 'stock', label: 'Tồn theo kho' },
    { id: 'movements', label: 'Lịch sử biến động' },
  ];

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader title="Tồn kho" description="Theo dõi tồn kho theo kho và SKU." />

        <div className="border-b border-gray-200">
          <nav className="-mb-px flex gap-6" aria-label="Nhóm màn hình tồn kho">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => showTab(tab.id)}
                aria-current={activeTab === tab.id ? 'page' : undefined}
                className={cn(
                  'border-b-2 px-1 py-3 text-sm font-medium transition-colors',
                  activeTab === tab.id
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700',
                )}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {activeTab === 'stock' && (
          <>
            {(canExport || canImport || accessError) && (
              <div className="flex flex-wrap items-center gap-2" aria-label="Công cụ Excel tồn kho">
                {canExport && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Download className="h-4 w-4" />}
                    onClick={() => setExportOpen(true)}
                  >
                    Xuất Excel
                  </Button>
                )}
                {canImport && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Upload className="h-4 w-4" />}
                    onClick={() => setCountOpen(true)}
                  >
                    Kiểm kê XLSX
                  </Button>
                )}
                {canExport && selectedIds.size > 0 && (
                  <>
                    <p role="status" className="text-sm text-gray-600">
                      {selectedIds.size.toLocaleString()} dòng đã chọn
                    </p>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
                      Bỏ chọn
                    </Button>
                  </>
                )}
                {accessError && (
                  <Button variant="ghost" size="sm" onClick={() => void refreshAccess()}>
                    Tải lại quyền tồn kho
                  </Button>
                )}
              </div>
            )}
            <InventoryStockTable
              data={stockData}
              isLoading={stockLoading}
              isError={stockError}
              onRetry={() => void refetchStock()}
              filters={stockFilters}
              onFiltersChange={setStockFilters}
              onReset={resetStockFilters}
              onOpenFilters={() => setStockFiltersOpen(true)}
              activeFilterCount={stockActiveFilterCount}
              canWrite={canWrite}
              onImport={openImport}
              onAdjust={openAdjust}
              onHistory={(stock) => showTab('movements', stock)}
              warehouses={warehouses}
              onImportNew={() => openImport()}
              onAdjustNew={() => openAdjust()}
              checkingAccess={checkingAccess}
              accessError={accessError}
              exportSelection={canExport ? { ids: selectedIds, setSelected } : undefined}
            />
          </>
        )}

        {activeTab === 'movements' && (
          <StockMovementsTable
            data={movementsData}
            isLoading={movementsLoading}
            isError={movementsError}
            onRetry={() => void refetchMovements()}
            filters={movementFilters}
            onFiltersChange={setMovementFilters}
            onReset={resetMovementFilters}
            warehouses={warehouses}
          />
        )}
      </div>

      {canExport && exportOpen && (
        <InventoryExportModal
          filter={exportFilter}
          selectedIds={Array.from(selectedIds)}
          onClose={closeExport}
          onForbidden={() => void refreshAccess()}
        />
      )}

      {(countOpen || countBatch !== null) && (
        <InventoryCountModal
          key={actor ?? undefined}
          actor={actor}
          allowed={canImport}
          batchId={countBatch}
          onBatchChange={updateCountBatch}
          onClose={closeCount}
          onRefreshAccess={refreshAccess}
          onOpenExport={canExport ? openExportFromCount : undefined}
        />
      )}

      <InventoryFiltersDrawer
        open={stockFiltersOpen}
        onClose={() => setStockFiltersOpen(false)}
        filters={stockFilters}
        warehouses={warehouses}
        onApply={setStockFilters}
        onReset={resetStockFilters}
      />

      {canWrite && actor && operation && (
        <StockOperationModal
          key={`${actor}:${operation}:${stockContext?.id ?? 'new'}`}
          mode={operation}
          actor={actor}
          context={stockContext}
          warehouses={warehouses}
          onClose={closeOperation}
          onSubmit={recordTransaction}
        />
      )}
    </AdminLayout>
  );
}
