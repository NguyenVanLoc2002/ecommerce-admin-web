import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { inventoryService } from '../services/inventoryService';
import { BookMarked } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { Drawer } from '@/shared/components/ui/Drawer';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { ReservationVariantPicker } from './ReservationVariantPicker';
import { DataTable } from '@/shared/components/table/DataTable';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Pagination } from '@/shared/components/table/Pagination';
import { Select } from '@/shared/components/ui/Select';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { cn } from '@/shared/utils/cn';
import type { ColumnDef } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type {
  Reservation,
  ReservationParams,
  ReservationStatus,
  Warehouse,
} from '../types/inventory.types';

const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang giữ' },
  { value: 'RELEASED', label: 'Đã nhả' },
  { value: 'EXPIRED', label: 'Hết hạn' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const reservationStatusStyle: Record<ReservationStatus, string> = {
  ACTIVE: 'bg-primary-50 text-primary-700 border-primary-200',
  RELEASED: 'bg-gray-100 text-gray-600 border-gray-200',
  EXPIRED: 'bg-warning-50 text-warning-700 border-warning-200',
  CANCELLED: 'bg-danger-50 text-danger-600 border-danger-200',
};

interface ReservationTableProps {
  data: PaginatedResponse<Reservation> | undefined;
  isLoading: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  onReset: () => void;
  filters: ReservationParams;
  onFiltersChange: (updates: Partial<ReservationParams>) => void;
  warehouses: Pick<Warehouse, 'id' | 'name'>[];
  allowUnknownWarehouse?: boolean;
  canReadInventory?: boolean;
  canReadProducts?: boolean;
  actor?: string | null;
}

export function ReservationTable({
  data,
  isLoading,
  errorMessage,
  onRetry,
  onReset,
  filters,
  onFiltersChange,
  warehouses,
  allowUnknownWarehouse = true,
  canReadInventory = false,
  canReadProducts = false,
  actor,
}: ReservationTableProps) {
  const [selectedId, setSelectedId] = useState<string>();
  const [variantPickerOpen, setVariantPickerOpen] = useState(false);
  const [selectedVariantLabel, setSelectedVariantLabel] = useState<{ id: string; sku: string }>();
  const selected = data?.items.find(({ id }) => id === selectedId);
  const canReadOrder = usePermission('orders', 'read');
  const canReadWarehouses = usePermission('warehouses', 'read');
  const matchedVariant = data?.items.find(({ variantId }) => variantId === filters.variantId);
  const activeVariantLabel = matchedVariant?.variantSku
    || (selectedVariantLabel?.id === filters.variantId ? selectedVariantLabel?.sku : undefined);
  const scopeLabel = allowUnknownWarehouse
    ? 'Phạm vi: quyền xem hàng giữ chỗ toàn cục.'
    : `Phạm vi: ${warehouses.length} kho được cấp quyền xem hàng giữ chỗ.`;
  const warehouseOptions = [
    { value: '', label: 'Tất cả kho' },
    ...warehouses.map((w) => ({ value: w.id, label: w.name })),
    ...(allowUnknownWarehouse &&
    filters.warehouseId &&
    !warehouses.some((w) => w.id === filters.warehouseId)
      ? [{ value: filters.warehouseId, label: filters.warehouseId }]
      : []),
  ];

  const statusOptions =
    filters.status && !STATUS_OPTIONS.some(({ value }) => value === filters.status)
      ? [...STATUS_OPTIONS, { value: filters.status, label: 'Trạng thái không hợp lệ' }]
      : STATUS_OPTIONS;
  const outOfRange = data && data.page > 0 && data.page >= data.totalPages;

  const columns = useMemo<ColumnDef<Reservation>[]>(
    () => [
      {
        id: 'order',
        header: 'Đơn hàng',
        cell: ({ row }) => (
          <button
            type="button"
            className="font-mono text-sm font-medium text-primary-700 hover:underline"
            onClick={() => setSelectedId(row.original.id)}
          >
            {row.original.orderCode ? `#${row.original.orderCode}` : (row.original.orderId ?? '—')}
          </button>
        ),
      },
      {
        id: 'reservation',
        header: 'Mã giữ hàng',
        className: 'whitespace-nowrap',
        cell: ({ row }) => (
          <button
            type="button"
            className="rounded font-mono text-sm text-primary-700 hover:underline focus-visible:outline focus-visible:outline-primary-500"
            aria-label={`Xem lượt giữ hàng ${row.original.id}`}
            title={row.original.id}
            onClick={() => setSelectedId(row.original.id)}
          >
            {row.original.id.length > 12 ? `${row.original.id.slice(0, 8)}…` : row.original.id}
          </button>
        ),
      },
      {
        id: 'variant',
        header: 'SKU / Biến thể',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium text-gray-900 font-mono">
              {row.original.variantSku ?? '—'}
            </p>
            <p className="text-xs text-gray-600">{row.original.variantName}</p>
          </div>
        ),
      },
      {
        id: 'warehouse',
        header: 'Kho',
        cell: ({ row }) => (
          <span className="text-sm text-gray-600">
            {row.original.warehouseName ?? row.original.warehouseId ?? '—'}
          </span>
        ),
      },
      {
        id: 'quantity',
        header: 'Số lượng',
        headerClassName: 'text-right',
        className: 'text-right tabular-nums font-medium',
        cell: ({ row }) => row.original.quantity,
      },
      {
        id: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <span
            className={cn(
              'inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium',
              reservationStatusStyle[row.original.status] ?? 'bg-gray-100 text-gray-600',
            )}
          >
            {STATUS_OPTIONS.find(({ value }) => value === row.original.status)?.label ?? 'Trạng thái chưa xác định'}
          </span>
        ),
      },
      {
        id: 'expiresAt',
        header: 'Hết hạn lúc',
        cell: ({ row }) => (
          <span className="text-xs text-gray-500">
            {row.original.expiresAt ? formatDateTime(row.original.expiresAt) : '—'}
          </span>
        ),
      },
      {
        id: 'createdAt',
        header: 'Thời điểm tạo',
        cell: ({ row }) => (
          <span className="text-xs text-gray-400">{formatDateTime(row.original.createdAt)}</span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="min-w-0 space-y-4">
      <p className="rounded-md border border-line bg-gray-50 px-3 py-2 text-sm text-gray-600">
        {scopeLabel} Đây là màn hình chỉ đọc.
      </p>
      {variantPickerOpen && (
        <ReservationVariantPicker
          actor={actor}
          warehouses={warehouses}
          globalAccess={allowUnknownWarehouse}
          canSearchInventory={canReadInventory}
          warehouseId={filters.warehouseId}
          visibleReservations={!isLoading && !errorMessage ? data?.items : undefined}
          onClose={() => setVariantPickerOpen(false)}
          onChoose={(row) => {
            setSelectedVariantLabel({ id: row.variantId, sku: row.sku });
            onFiltersChange({ variantId: row.variantId });
            setVariantPickerOpen(false);
          }}
        />
      )}
      {selected && !errorMessage && !isLoading && (
        <Drawer open onClose={() => setSelectedId(undefined)} title="Chi tiết lượt giữ hàng" description="Thông tin chỉ đọc từ lượt giữ hàng.">
          <dl className="grid gap-x-4 gap-y-5 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-gray-500">Mã giữ hàng</dt>
              <dd className="mt-1 space-y-1">
                <p className="break-all font-mono">{selected.id}</p>
                <CopyValueButton value={selected.id} label="Sao chép mã giữ hàng" copiedLabel="Đã sao chép" />
              </dd>
            </div>
            <div>
              <dt className="text-gray-500">Đơn hàng</dt>
              <dd>
                {selected.orderId && canReadOrder ? (
                  <Link className="text-primary-700 hover:underline" to={routes.orders.detail(selected.orderId)}>
                    {selected.orderCode ?? selected.orderId}
                  </Link>
                ) : selected.orderCode ?? selected.orderId ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-gray-500">Kho</dt>
              <dd className="break-words">
                {selected.warehouseId && canReadWarehouses ? (
                  <Link className="text-primary-700 hover:underline" to={`${routes.warehouses.list}?warehouseId=${encodeURIComponent(selected.warehouseId)}`}>
                    {selected.warehouseName ?? selected.warehouseId}
                  </Link>
                ) : selected.warehouseName ?? selected.warehouseId ?? '—'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-gray-500">SKU / Biến thể</dt>
              <dd className="break-words">
                {selected.variantId && canReadInventory ? (
                  <Link
                    className="text-primary-700 hover:underline"
                    to={`${routes.inventory.stock}?${new URLSearchParams({
                      'stock.variantId': selected.variantId,
                      ...(selected.warehouseId ? { 'stock.warehouseId': selected.warehouseId } : {}),
                    }).toString()}`}
                  >
                    {selected.variantSku ?? selected.variantId}
                  </Link>
                ) : selected.variantSku ?? selected.variantId}
                {selected.variantName && <p className="text-gray-600">{selected.variantName}</p>}
                {canReadInventory && canReadProducts && actor && selected.variantId && selected.warehouseId && (allowUnknownWarehouse || warehouses.some(({ id }) => id === selected.warehouseId)) && (
                  <ReservationProductLink actor={actor} variantId={selected.variantId} warehouseId={selected.warehouseId} />
                )}
              </dd>
            </div>
            <div><dt className="text-gray-500">Số lượng giữ</dt><dd>{selected.quantity}</dd></div>
            <div><dt className="text-gray-500">Trạng thái</dt><dd>{STATUS_OPTIONS.find(({ value }) => value === selected.status)?.label ?? 'Trạng thái chưa xác định'}</dd></div>
            <div><dt className="text-gray-500">Thời điểm tạo</dt><dd>{formatDateTime(selected.createdAt)}</dd></div>
            <div><dt className="text-gray-500">Hết hạn lúc</dt><dd>{selected.expiresAt ? formatDateTime(selected.expiresAt) : '—'}</dd></div>
          </dl>
        </Drawer>
      )}
      <form
        key={JSON.stringify([
          filters.orderId,
          filters.variantId,
          filters.warehouseId,
          filters.status,
        ])}
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const read = (field: string) => (values.get(field) as string | null)?.trim() || undefined;
          onFiltersChange({
            orderId: read('orderId'),
            variantId: filters.variantId,
            warehouseId: read('warehouseId'),
            status: read('status'),
          });
        }}
      >
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor="reservation-order">ID đơn hàng</label>
          <Input id="reservation-order" name="orderId" defaultValue={filters.orderId} />
        </div>
        <div className="flex max-w-full flex-col gap-1 text-sm">
          <span id="reservation-variant-label">Biến thể / SKU</span>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setVariantPickerOpen(true)}
              aria-labelledby="reservation-variant-label reservation-variant-value"
            >
              <span id="reservation-variant-value">{activeVariantLabel || (filters.variantId ? 'Đang lọc theo biến thể' : 'Tìm biến thể')}</span>
            </Button>
            {filters.variantId && (
              <Button type="button" variant="ghost" onClick={() => onFiltersChange({ variantId: undefined })}>
                Bỏ lọc biến thể
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor="reservation-warehouse">Kho</label>
          <Select
            id="reservation-warehouse"
            name="warehouseId"
            options={warehouseOptions}
            defaultValue={filters.warehouseId ?? ''}
          />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor="reservation-status">Trạng thái</label>
          <Select
            id="reservation-status"
            name="status"
            options={statusOptions}
            defaultValue={filters.status ?? ''}
          />
        </div>
        <Button type="submit">Áp dụng</Button>
        <Button type="reset" variant="secondary" onClick={onReset}>
          Đặt lại bộ lọc
        </Button>
      </form>

      {isLoading ? (
        <div role="status" aria-label="Đang tải giữ hàng">
          <SkeletonTable rows={8} />
        </div>
      ) : errorMessage ? (
        <>
          <ErrorCard message={errorMessage} onRetry={onRetry} />
          {filters.page > 0 && (
            <Button variant="secondary" onClick={() => onFiltersChange({ page: 0 })}>
              Về trang đầu
            </Button>
          )}
        </>
      ) : outOfRange ? (
        <EmptyState
          icon={<BookMarked className="h-10 w-10" />}
          title="Trang này nằm ngoài phạm vi"
          action={{ label: 'Về trang đầu', onClick: () => onFiltersChange({ page: 0 }) }}
        />
      ) : (
        <>
          <DataTable
            data={data?.items ?? []}
            columns={columns}
            getRowId={(row) => String(row.id)}
            emptyState={
              <EmptyState
                icon={<BookMarked className="h-10 w-10" />}
                title="Không có lượt giữ hàng"
                message="Thử thay đổi hoặc đặt lại bộ lọc."
              />
            }
          />

          {data && data.totalItems > 0 && (
            <Pagination
              pagination={data}
              onPageChange={(page) => onFiltersChange({ page })}
              onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
            />
          )}
        </>
      )}
    </div>
  );
}


function ReservationProductLink({ actor, variantId, warehouseId }: {
  actor: string;
  variantId: string;
  warehouseId: string;
}) {
  const stock = useQuery({
    queryKey: [...queryKeys.inventory.all, 'reservation-product', actor, variantId, warehouseId],
    // The inventory detail contract omits productId; the list projection
    // includes it and supports filtering by this exact stock pair.
    queryFn: () => inventoryService.getStock({ variantId, warehouseId, page: 0, size: 1 }),
    retry: false,
    gcTime: 0,
  });
  const product = !stock.isError
    ? stock.data?.items.find((row) => row.variantId === variantId && row.warehouseId === warehouseId)
    : undefined;
  if (!product?.productId) return null;

  return (
    <Link className="mt-1 inline-block text-primary-700 hover:underline" to={routes.products.detail(product.productId)}>
      {product.productName || 'Xem sản phẩm'}
    </Link>
  );
}
