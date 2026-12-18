import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CircleAlert, PackageCheck, ShoppingBag, SlidersHorizontal, Truck, UserRound } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { FilterChips, type FilterChip } from '@/shared/components/table/FilterChips';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { Tooltip } from '@/shared/components/ui/Tooltip';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { routes } from '@/constants/routes';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { OrderSummary, OrderListParams } from '../types/order.types';
import { visibleOrderAttention, orderAttention, orderDateParts, orderPaymentMethod, orderStage } from '../utils/orderPresentation';
import { OrderStageBadge } from './OrderStageBadge';

// Keep these widths and density scoped to Orders: other grids retain their defaults.
const column = (width: string, header = '', body = '') => ({
  headerClassName: `whitespace-nowrap px-2 py-2.5 ${width} ${header}`,
  className: `px-2 py-1.5 ${body}`,
});

const pinnedAction = 'sticky right-0 z-10 border-l border-line bg-inherit';

interface OrderTableProps {
  data: PaginatedResponse<OrderSummary> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: OrderListParams;
  onFiltersChange: (updates: Partial<OrderListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
  canReadCustomers?: boolean;
  errorMessage?: string;
}

export function OrderTable({
  data, isLoading, isError, onRetry, filters, onFiltersChange,
  sort, onSortChange, onOpenFilters, canReadCustomers = false, errorMessage,
}: OrderTableProps) {
  const chips: FilterChip[] = [
    ...(filters.status ? [{ key: 'status', label: 'Đơn', value: orderStage('order', filters.status).label }] : []),
    ...(filters.paymentStatus ? [{ key: 'paymentStatus', label: 'Thanh toán', value: orderStage('payment', filters.paymentStatus).label }] : []),
    ...(filters.paymentMethod ? [{ key: 'paymentMethod', label: 'Phương thức', value: orderPaymentMethod(filters.paymentMethod) }] : []),
    ...(filters.shipmentStatus ? [{ key: 'shipmentStatus', label: 'Vận đơn', value: orderStage('shipment', filters.shipmentStatus).label }] : []),
    ...(filters.createdFrom ? [{ key: 'createdFrom', label: 'Từ', value: filters.createdFrom.replace('T', ' ') }] : []),
    ...(filters.createdTo ? [{ key: 'createdTo', label: 'Đến', value: filters.createdTo.replace('T', ' ') }] : []),
  ];
  const filtered = Boolean(chips.length || filters.keyword || filters.customerId);
  const clearFilters = () => onFiltersChange({
    keyword: undefined, status: undefined, paymentStatus: undefined, paymentMethod: undefined,
    shipmentStatus: undefined, createdFrom: undefined, createdTo: undefined, page: 0,
  });

  const columns = useMemo<ColumnDef<OrderSummary>[]>(() => [
    {
      id: 'orderCode', header: 'Mã đơn hàng', enableSorting: true,
      ...column('w-[8.25rem]', 'pl-3 pr-1', 'pl-3 pr-1'),
      cell: ({ row }) => <Link className="block w-fit max-w-full rounded font-semibold text-primary-700 hover:underline focus-visible:outline-primary-600 [overflow-wrap:anywhere]"
        to={routes.orders.detail(row.original.id)}>#{row.original.orderCode}</Link>,
    },
    {
      id: 'customer', header: 'Khách tại thời điểm mua', ...column('w-[9.125rem]', 'whitespace-normal px-1.5', 'px-1.5'),
      cell: ({ row }) => {
        const item = row.original;
        const email = item.customerSnapshotAvailable ? item.customerEmailSnapshot : null;
        const name = item.customerSnapshotAvailable ? item.customerNameSnapshot ?? 'Chưa có tên' : 'Chưa lưu thông tin lúc đặt đơn';
        return <div className="max-w-48">
          <div className="flex items-start gap-1">
            <p className="min-w-0 text-sm font-semibold leading-tight text-gray-900 [overflow-wrap:anywhere]">{name}</p>
            {canReadCustomers && item.currentCustomerProfileAvailable &&
              <Link aria-label="Hồ sơ hiện tại" title="Hồ sơ hiện tại"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded text-primary-700 hover:bg-primary-50 focus-visible:outline-primary-600"
                to={routes.customers.detail(item.customerId)}>
                <UserRound className="size-3.5" aria-hidden />
              </Link>}
          </div>
          {email && <Tooltip content={email} className="[overflow-wrap:anywhere]">
            <span tabIndex={0} className="max-w-32 truncate rounded text-xs text-gray-600 focus-visible:outline-primary-600">{email}</span>
          </Tooltip>}
        </div>;
      },
    },
    {
      id: 'status', header: 'Trạng thái đơn', enableSorting: true, ...column('w-32', 'px-1.5', 'px-1.5'),
      cell: ({ row }) => <OrderStageBadge compact kind="order" status={row.original.status} />,
    },
    {
      id: 'payment', header: 'Thanh toán', ...column('w-[9.125rem]', 'px-1.5', 'px-1.5'),
      cell: ({ row }) => <div className="grid justify-items-start gap-0.5">
        <OrderStageBadge compact kind="payment" status={row.original.paymentStatus} paymentMethod={row.original.paymentMethod} />
        {row.original.paymentMethod && <span className="text-xs text-gray-600">{orderPaymentMethod(row.original.paymentMethod)}</span>}
      </div>,
    },
    {
      id: 'fulfillment', header: 'Vận đơn', ...column('w-[8.625rem]', 'px-1.5', 'px-1.5'),
      cell: ({ row }) => <div className="grid max-w-32 justify-items-start gap-0.5">
        <OrderStageBadge compact kind="shipment" status={row.original.shipmentStatus} />
        {(row.original.carrier || row.original.trackingNumber) &&
          <span className="text-xs text-gray-600 [overflow-wrap:anywhere]">
            {[row.original.carrier, row.original.trackingNumber].filter(Boolean).join(' · ')}
          </span>}
      </div>,
    },
    {
      id: 'attention', header: 'Cần xử lý', ...column('w-[7.25rem]'),
      cell: ({ row }) => {
        const attention = visibleOrderAttention(row.original);
        const { attentionReason } = row.original;
        return attention ? <OrderAttention code={attention} reason={attentionReason} /> : <span className="text-gray-500">—</span>;
      },
    },
    {
      id: 'totalAmount', header: 'Giá trị', enableSorting: true,
      ...column('w-36', 'text-right', 'text-right tabular-nums [overflow-wrap:anywhere]'),
      cell: ({ row }) => <span className="font-semibold text-gray-900">{formatMoney(row.original.totalAmount)}</span>,
    },
    {
      id: 'createdAt', header: 'Tạo lúc', enableSorting: true, ...column('w-24', 'px-1.5', 'px-1.5'),
      cell: ({ row }) => {
        const { date, time } = orderDateParts(row.original.createdAt);
        return <time dateTime={row.original.createdAt} className="block whitespace-nowrap text-sm tabular-nums text-gray-900">
          {date}{time && <span className="block text-xs text-gray-600">{time}</span>}
        </time>;
      },
    },
    {
      id: 'actions', header: 'Thao tác',
      ...column('w-16 xl:w-[6.25rem]', `${pinnedAction} px-1.5`, `${pinnedAction} px-1.5`),
      cell: ({ row }) => <Link
        className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-line px-2 py-1 text-sm font-semibold hover:bg-primary-50 focus-visible:outline-primary-600 xl:min-h-9"
        to={routes.orders.detail(row.original.id)} aria-label={`Chi tiết đơn ${row.original.orderCode}`} title="Chi tiết đơn hàng">
        <span className="hidden xl:inline">Chi tiết</span><ArrowUpRight className="size-4" aria-hidden />
      </Link>,
    },
  ], [canReadCustomers]);

  return <section aria-label="Danh sách đơn hàng" className="min-w-0 rounded-xl border border-line bg-white">
    <div className="space-y-2 px-3 py-3 sm:px-4">
      <TableToolbar className="gap-2 [&>div:first-child]:max-w-none [&>div:first-child]:basis-44"
        searchValue={filters.keyword ?? ''}
        onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined, page: 0 })}
        searchPlaceholder="Tìm mã đơn, tên hoặc email"
        actions={<Button variant="secondary" size="sm" className="h-10" onClick={onOpenFilters} leftIcon={<SlidersHorizontal className="size-4" />}>
          Bộ lọc {chips.length > 0 && <span className="rounded-full bg-primary-50 px-1.5 text-xs text-primary-700">{chips.length}</span>}
        </Button>} />
      <FilterChips chips={chips} resetLabel="Đặt lại bộ lọc" removeLabel={(label) => `Bỏ bộ lọc ${label}`}
        onRemove={(key) => onFiltersChange({ [key]: undefined, page: 0 })} onReset={clearFilters} />
    </div>
    {isLoading ? <div className="px-3 pb-3 sm:px-4"><SkeletonTable rows={8} /></div> :
      isError ? <div className="px-3 pb-3 sm:px-4"><ErrorCard message={errorMessage} onRetry={onRetry} /></div> : <>
      <div role="region" aria-label="Bảng đơn hàng, có thể cuộn ngang" tabIndex={0}
        className="min-w-0 overflow-x-auto border-y border-line [container-type:inline-size] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600
          [&_td:last-child]:bg-white [&_tr:hover_td:last-child]:bg-gray-50 [&_th:last-child]:bg-gray-50">
        <DataTable className="overflow-visible rounded-none border-0 [&>table]:w-full [&>table]:min-w-[69.375rem] [&>table]:table-fixed xl:[&>table]:min-w-[71.625rem]"
          data={data?.items ?? []} columns={columns} getRowId={(row) => String(row.id)}
          sort={sort} onSortChange={onSortChange}
          emptyState={<div className="sticky left-0 max-w-[100cqi]">
            <EmptyState icon={<ShoppingBag className="size-10" />}
              title={filtered ? 'Không tìm thấy đơn hàng phù hợp' : 'Chưa có đơn hàng'}
              message={filtered ? 'Hãy thử từ khóa khác hoặc bỏ bớt bộ lọc.' : 'Đơn hàng sẽ xuất hiện khi khách đặt mua.'}
              action={filtered ? { label: 'Đặt lại bộ lọc', onClick: clearFilters } : undefined} />
          </div>}
        />
      </div>
      {data && data.totalItems > 0 && <Pagination pagination={data}
        onPageChange={(page) => onFiltersChange({ page })}
        onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })} />}
    </>}
  </section>;
}

export function OrderAttention({ code, reason }: { code: string; reason?: string | null }) {
  const { label, tone } = orderAttention(code);
  const Icon = code === 'READY_TO_SHIP' ? Truck : code === 'DELIVERED_AWAITING_COMPLETION' ? PackageCheck : CircleAlert;
  return <span title={reason ?? undefined} className={`inline-flex max-w-44 items-start gap-1.5 text-xs font-semibold ${tone}`}>
    <Icon className="mt-px size-3.5 shrink-0" aria-hidden />{label}
  </span>;
}
