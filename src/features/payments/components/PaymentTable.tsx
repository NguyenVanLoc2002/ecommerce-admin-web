import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal, CreditCard } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { FilterChips } from '@/shared/components/table/FilterChips';
import { Button } from '@/shared/components/ui/Button';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { routes } from '@/constants/routes';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { PaymentSummary, PaymentListParams } from '../types/payment.types';
import { PaymentRowActions } from './PaymentRowActions';
import { PaymentStatusPill } from './PaymentStatusPill';
import { paymentMethodLabel, paymentStatusLabel } from '../utils/paymentPresentation';

interface PaymentTableProps {
  data: PaginatedResponse<PaymentSummary> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: PaymentListParams;
  onFiltersChange: (updates: Partial<PaymentListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
  onResetFilters: () => void;
}

export function PaymentTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  onOpenFilters,
  onResetFilters,
}: PaymentTableProps) {

  const chips = [
    filters.method && { key: 'method', label: 'Phương thức', value: paymentMethodLabel(filters.method) },
    filters.status && { key: 'status', label: 'Trạng thái', value: paymentStatusLabel(filters.status) },
    filters.dateFrom && { key: 'dateFrom', label: 'Từ ngày', value: formatDate(filters.dateFrom) },
    filters.dateTo && { key: 'dateTo', label: 'Đến ngày', value: formatDate(filters.dateTo) },
  ].filter((entry): entry is { key: string; label: string; value: string } => Boolean(entry));
  const columns = useMemo<ColumnDef<PaymentSummary>[]>(
    () => [
      {
        id: 'paymentCode',
        header: 'Mã thanh toán',
        cell: ({ row }) => (
          <Link to={routes.payments.detail(row.original.id)}
            className="break-all rounded-sm font-mono text-sm font-semibold text-primary-700 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500">
            {row.original.paymentCode || 'Xem thanh toán'}
          </Link>
        ),
      },
      {
        id: 'order',
        header: 'Đơn hàng liên kết',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="whitespace-nowrap font-medium">{row.original.orderCode || '—'}</p>
            {row.original.customer.fullName && <p className="mt-0.5 max-w-40 break-words text-xs text-gray-600">{row.original.customer.fullName}</p>}
          </div>
        ),
      },
      {
        id: 'method',
        header: 'Phương thức',
        cell: ({ row }) => (
          <span className="text-sm text-gray-700">
            {paymentMethodLabel(row.original.method)}
          </span>
        ),
      },
      {
        id: 'amount',
        header: 'Số tiền giao dịch',
        headerClassName: 'text-right',
        className: 'text-right',
        cell: ({ row }) => (
          <span className="text-sm font-semibold text-gray-900 tabular-nums">
            {formatMoney(row.original.amount)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        enableSorting: true,
        cell: ({ row }) => (
          <PaymentStatusPill status={row.original.status} />
        ),
      },
      {
        id: 'paidAt',
        header: 'Mốc thanh toán',
        cell: ({ row }) => (
          <span className="text-xs text-gray-500 whitespace-nowrap">
            {row.original.paidAt ? (
              formatDateTime(row.original.paidAt)
            ) : (
              <span className="text-gray-300">—</span>
            )}
          </span>
        ),
      },
      {
        id: 'createdAt',
        header: 'Ngày tạo',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-xs text-gray-500 whitespace-nowrap">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        className: 'w-16',
        cell: ({ row }) => <PaymentRowActions payment={row.original} />,
      },
    ],
    [],
  );


  return (
    <div className="space-y-4">
      <TableToolbar
        searchValue={filters.orderCode ?? ''}
        onSearchChange={(orderCode) =>
          onFiltersChange({ orderCode: orderCode || undefined, page: 0 })
        }
        searchPlaceholder="Tìm theo mã đơn hàng…"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenFilters}
            leftIcon={<SlidersHorizontal className="h-4 w-4" />}
          >
            Bộ lọc
            {chips.length > 0 && (
              <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white">
                {chips.length}
              </span>
            )}
          </Button>
        }
      />

      <FilterChips chips={chips} resetLabel="Đặt lại bộ lọc" removeLabel={(label) => `Bỏ bộ lọc ${label}`}
        onRemove={(key) => onFiltersChange({ [key]: undefined, page: 0 })} onReset={onResetFilters} />

      {isLoading ? <SkeletonTable rows={8} /> : isError ? <ErrorCard onRetry={onRetry} /> : <DataTable
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => String(row.id)}
        sort={sort}
        onSortChange={onSortChange}
        emptyState={
          <EmptyState
            icon={<CreditCard className="h-10 w-10" />}
            title="Không tìm thấy khoản thanh toán"
            message={filters.orderCode || chips.length ? "Thử thay đổi mã đơn hàng hoặc bộ lọc." : "Khoản thanh toán xuất hiện sau khi tạo đơn hàng."}
          />
        }
      />}

      {!isLoading && !isError && data && data.totalItems > 0 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page } as Partial<PaymentListParams>)}
          onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })}
        />
      )}
    </div>
  );
}
