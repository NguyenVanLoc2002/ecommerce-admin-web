import { useMemo, useState } from 'react';
import { BookMarked } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { Drawer } from '@/shared/components/ui/Drawer';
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
}: ReservationTableProps) {
  const [selectedId, setSelectedId] = useState<string>();
  const selected = data?.items.find(({ id }) => id === selectedId);
  const canReadOrder = usePermission('orders', 'read');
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
        id: 'variant',
        header: 'SKU / Biến thể',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium text-gray-900 font-mono">
              {row.original.variantSku ?? row.original.variantId}
            </p>
            <p className="text-xs text-gray-400">{row.original.variantName}</p>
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
            {STATUS_OPTIONS.find(({ value }) => value === row.original.status)?.label ?? row.original.status}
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
    <div className="space-y-4">
      {selected && !errorMessage && !isLoading && (
        <Drawer open onClose={() => setSelectedId(undefined)} title="Chi tiết giữ tồn">
          <dl className="space-y-4 text-sm">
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
            <div><dt className="text-gray-500">Kho</dt><dd>{selected.warehouseName ?? selected.warehouseId ?? '—'}</dd></div>
            <div><dt className="text-gray-500">SKU / Biến thể</dt><dd>{selected.variantSku ?? selected.variantId} {selected.variantName}</dd></div>
            <div><dt className="text-gray-500">Số lượng giữ</dt><dd>{selected.quantity}</dd></div>
            <div><dt className="text-gray-500">Trạng thái</dt><dd>{STATUS_OPTIONS.find(({ value }) => value === selected.status)?.label ?? selected.status}</dd></div>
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
            variantId: read('variantId'),
            warehouseId: read('warehouseId'),
            status: read('status'),
          });
        }}
      >
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor="reservation-order">ID đơn hàng</label>
          <Input id="reservation-order" name="orderId" defaultValue={filters.orderId} />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor="reservation-variant">ID biến thể</label>
          <Input id="reservation-variant" name="variantId" defaultValue={filters.variantId} />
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
        <div role="status" aria-label="Đang tải giữ tồn">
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
                title="Không có bản ghi giữ tồn"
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
