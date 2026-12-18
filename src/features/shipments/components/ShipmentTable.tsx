import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal, Truck, Plus } from 'lucide-react';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { safeTrackingUrl, shipmentStatusLabels } from '../utils/shipmentDisplay';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { Button } from '@/shared/components/ui/Button';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { routes } from '@/constants/routes';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { ShipmentSummary, ShipmentListParams } from '../types/shipment.types';
import { ShipmentRowActions } from './ShipmentRowActions';

interface ShipmentTableProps {
  data: PaginatedResponse<ShipmentSummary> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: ShipmentListParams;
  onFiltersChange: (updates: Partial<ShipmentListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
  onCreateNew?: () => void;
}

function TrackingCell({ code, url }: { code: string; url?: string | null }) {
  const href = safeTrackingUrl(url);
  return (
    <div className="mt-1 flex max-w-48 flex-wrap items-center gap-1">
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="break-all font-mono text-xs text-primary-700 hover:underline">{code}</a>
      ) : <span className="break-all font-mono text-xs text-gray-600">{code}</span>}
      <CopyValueButton value={code} label="Sao chép mã theo dõi" copiedLabel="Đã sao chép" className="relative shrink-0 p-1 [&>span]:sr-only" />
    </div>
  );
}

export function ShipmentTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  onOpenFilters,
  onCreateNew,
}: ShipmentTableProps) {

  const hasActiveFilters =
    filters.status !== undefined ||
    filters.dateFrom !== undefined ||
    filters.dateTo !== undefined ||
    filters.orderId !== undefined ||
    filters.carrier !== undefined ||
    filters.carrierId !== undefined;

  const columns = useMemo<ColumnDef<ShipmentSummary>[]>(
    () => [
      {
        id: 'tracking',
        header: 'Vận đơn / mã theo dõi',
        cell: ({ row }) => (
          <div className="max-w-48">
            <Link className="break-all font-mono text-sm font-semibold text-primary-700 hover:underline" to={routes.shipments.detail(row.original.id)}>
              {row.original.shipmentCode || 'Chi tiết vận đơn'}
            </Link>
            {row.original.trackingNumber && <TrackingCell code={row.original.trackingNumber} url={row.original.providerTrackingUrl} />}
          </div>
        ),
      },
      {
        id: 'orderCode',
        header: 'Đơn hàng',
        cell: ({ row }) => <span className="break-all font-mono text-xs text-gray-600">#{row.original.orderCode}</span>,
      },
      {
        id: 'customer',
        header: 'Người nhận',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-medium text-gray-900">{row.original.customer.fullName}</p>
            <p className="text-xs text-gray-400">{row.original.customer.phone}</p>
          </div>
        ),
      },
      {
        id: 'carrier',
        header: 'Đơn vị vận chuyển',
        cell: ({ row }) => (
          <div>
            <p className="text-sm text-gray-700">
              {row.original.carrier ?? row.original.carrierCode ?? <span className="text-gray-300">—</span>}
            </p>
            {(row.original.carrierCode || row.original.carrierProviderType) && (
              <p className="text-xs text-gray-400">
                {[
                  row.original.carrierCode,
                  row.original.carrierProviderType
                    ? formatEnumLabel(row.original.carrierProviderType)
                    : null,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Vận đơn nội bộ',
        enableSorting: true,
        cell: ({ row }) => (
          <div className="space-y-1">
            <StatusBadge type="shipment" status={row.original.status} label={shipmentStatusLabels[row.original.status]} />

          </div>
        ),
      },
      {
        id: 'providerStatus',
        header: 'Trạng thái hãng',
        cell: ({ row }) => <span className="break-all text-xs text-gray-600">{row.original.providerStatus ?? '—'}</span>,
      },
      {
        id: 'shippingFee',
        header: 'Cước',
        cell: ({ row }) => (
          <span className="text-sm text-gray-600 whitespace-nowrap">
            {row.original.shippingFee !== null ? (
              formatMoney(row.original.shippingFee)
            ) : (
              <span className="text-gray-300">—</span>
            )}
          </span>
        ),
      },
      {
        id: 'estimatedDeliveryDate',
        header: 'Dự kiến giao',
        cell: ({ row }) => (
          <span className="text-sm text-gray-600 whitespace-nowrap">
            {row.original.estimatedDeliveryDate ? (
              formatDate(row.original.estimatedDeliveryDate)
            ) : (
              <span className="text-gray-300">—</span>
            )}
          </span>
        ),
      },
      {
        id: 'updatedAt',
        header: 'Cập nhật',
        cell: ({ row }) => (
          <span className="text-xs text-gray-500 whitespace-nowrap">
            {formatDateTime(row.original.updatedAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        className: 'w-16',
        cell: ({ row }) => <ShipmentRowActions shipment={row.original} />,
      },
    ],
    [],
  );

  if (isLoading) return <SkeletonTable rows={8} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.orderCode ?? ''}
        onSearchChange={(orderCode) =>
          onFiltersChange({ orderCode: orderCode || undefined, page: 0 })
        }
        searchPlaceholder="Tìm mã đơn hàng…"
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenFilters}
              leftIcon={<SlidersHorizontal className="h-4 w-4" />}
            >
              Bộ lọc
              {hasActiveFilters && (
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white">
                  !
                </span>
              )}
            </Button>
            {onCreateNew && <Button
              size="sm"
              onClick={onCreateNew}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Tạo vận đơn
            </Button>}
          </>
        }
      />

      <DataTable
        className="relative"
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        sort={sort}
        onSortChange={onSortChange}
        emptyState={
          <EmptyState
            icon={<Truck className="h-10 w-10" />}
            title="Không tìm thấy vận đơn"
            message="Thử đổi hoặc đặt lại bộ lọc."
            action={onCreateNew ? { label: 'Tạo vận đơn', onClick: onCreateNew } : undefined}
          />
        }
      />

      {data && data.totalPages > 1 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page } as Partial<ShipmentListParams>)}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 } as Partial<ShipmentListParams>)}
        />
      )}
    </div>
  );
}
