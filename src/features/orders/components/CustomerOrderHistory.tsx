import { Link } from 'react-router-dom';
import { Search, ShoppingBag } from 'lucide-react';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import type { ColumnDef } from '@/shared/components/table/types';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { AppError } from '@/shared/types/api.types';
import { OrderStatus } from '@/shared/types/enums';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { orderStage } from '../utils/orderPresentation';
import { useOrders } from '../hooks/useOrders';
import type { OrderListParams, OrderSummary } from '../types/order.types';

type HistoryFilters = Pick<
  OrderListParams,
  'page' | 'size' | 'keyword' | 'status' | 'createdFrom' | 'createdTo'
>;

const DEFAULT_FILTERS: HistoryFilters = {
  page: 0,
  size: 20,
  keyword: undefined,
  status: undefined,
  createdFrom: undefined,
  createdTo: undefined,
};

const FILTER_OPTIONS = { preserveLocationState: true };
const ORDER_STATUSES = Object.values(OrderStatus);
const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  ...ORDER_STATUSES.map((value) => ({ value, label: orderStage('order', value).label })),
];

const COLUMNS: ColumnDef<OrderSummary>[] = [
  {
    id: 'orderCode',
    header: 'Đơn hàng',
    cell: ({ row: { original } }) => (
      <Link
        to={routes.orders.detail(original.id)}
        className="whitespace-nowrap rounded-sm font-mono font-semibold text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        #{original.orderCode}
      </Link>
    ),
  },
  {
    id: 'status',
    header: 'Trạng thái',
    cell: ({ row }) => <StatusBadge type="order" status={row.original.status} label={orderStage('order', row.original.status).label} />,
  },
  {
    id: 'paymentStatus',
    header: 'Thanh toán',
    cell: ({ row }) =>
      row.original.paymentStatus ? (
        <StatusBadge type="order-payment" status={row.original.paymentStatus} label={orderStage('payment', row.original.paymentStatus, row.original.paymentMethod).label} />
      ) : (
        '—'
      ),
  },
  {
    id: 'total',
    header: 'Tổng giá trị',
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatMoney(row.original.totalAmount)}
      </span>
    ),
  },
  {
    id: 'createdAt',
    header: 'Ngày tạo',
    cell: ({ row }) => (
      <span className="whitespace-nowrap">{formatDateTime(row.original.createdAt)}</span>
    ),
  },
];

export function CustomerOrderHistory({ customerId }: { customerId: string }) {
  const [filters, setFilters, resetFilters] = useTableFilters(DEFAULT_FILTERS, FILTER_OPTIONS);
  const keyword = filters.keyword?.trim() ?? '';
  const debouncedKeyword = useDebounce(keyword, 300);
  const isSearching = keyword !== debouncedKeyword;
  const from = filters.createdFrom;
  const to = filters.createdTo;
  const invalidRange = Boolean(from && to && from > to);
  const status = ORDER_STATUSES.find((value) => value === filters.status);
  const page = Number.isSafeInteger(filters.page) && filters.page >= 0 ? filters.page : 0;
  const size = [10, 20, 50, 100].includes(filters.size) ? filters.size : DEFAULT_FILTERS.size;

  const { data, error, isError, isLoading, refetch } = useOrders(
    {
      customerId,
      page,
      size,
      sort: 'createdAt,desc',
      keyword: debouncedKeyword || undefined,
      status,
      createdFrom: from ? `${from}T00:00` : undefined,
      createdTo: to ? `${to}T23:59` : undefined,
    },
    !invalidRange && !isSearching,
  );
  const hasFilters = Boolean(keyword || status || from || to);
  const forbidden = isError && error instanceof AppError && error.code === 'FORBIDDEN';

  return (
    <section aria-label="Đơn hàng của khách hàng" className="space-y-4">
      {!forbidden && (
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1.5fr)_repeat(3,minmax(9rem,1fr))_auto]">
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Mã đơn
            <Input
              type="search"
              placeholder="Tìm mã đơn"
              value={filters.keyword ?? ''}
              onChange={(event) => setFilters({ keyword: event.target.value || undefined })}
              leftIcon={<Search className="h-4 w-4" aria-hidden />}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Trạng thái đơn
            <Select
              options={STATUS_OPTIONS}
              value={status ?? ''}
              onChange={(event) =>
                setFilters({ status: ORDER_STATUSES.find((value) => value === event.target.value) })
              }
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Tạo từ ngày
            <Input
              type="date"
              value={from ?? ''}
              onChange={(event) => setFilters({ createdFrom: event.target.value || undefined })}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Tạo đến ngày
            <Input
              type="date"
              value={to ?? ''}
              onChange={(event) => setFilters({ createdTo: event.target.value || undefined })}
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            onClick={resetFilters}
            disabled={!hasFilters && page === 0 && size === DEFAULT_FILTERS.size}
          >
            Xóa bộ lọc
          </Button>
        </div>
      )}
      {invalidRange ? (
        <p role="alert" className="text-sm text-danger-700">
          Ngày kết thúc không được trước ngày bắt đầu.
        </p>
      ) : isLoading || isSearching ? (
        <div role="status" aria-label="Đang tải đơn hàng của khách hàng">
          <SkeletonTable rows={4} />
        </div>
      ) : isError ? (
        <div role="alert">
          <ErrorCard
            message={
              forbidden
                ? 'Bạn không có quyền xem các đơn hàng này.'
                : 'Không tải được đơn hàng của khách hàng.'
            }
            onRetry={forbidden ? undefined : () => void refetch()}
          />
        </div>
      ) : (
        <>
          <DataTable
            columns={COLUMNS}
            data={data?.items ?? []}
            getRowId={(order) => order.id}
            emptyState={
              <EmptyState
                icon={<ShoppingBag className="h-10 w-10" />}
                title={hasFilters ? 'Không có đơn phù hợp' : 'Chưa có đơn hàng'}
                message={
                  hasFilters
                    ? 'Thử đổi mã đơn, trạng thái hoặc khoảng ngày.'
                    : 'Các đơn do khách hàng này đặt sẽ hiển thị tại đây.'
                }
              />
            }
          />
          {data && data.totalItems > 0 && (
            <Pagination
              pagination={data}
              onPageChange={(page) => setFilters({ page })}
              onPageSizeChange={(size) => setFilters({ size, page: 0 })}
            />
          )}
        </>
      )}
    </section>
  );
}
