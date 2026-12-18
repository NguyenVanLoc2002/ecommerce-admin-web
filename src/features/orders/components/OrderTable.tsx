import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CircleAlert, PackageCheck, ShoppingBag, SlidersHorizontal, Truck } from 'lucide-react';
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
import { orderAttention, orderDateParts, orderPaymentMethod, orderStage } from '../utils/orderPresentation';
import { OrderStageBadge } from './OrderStageBadge';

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
      id: 'orderCode', header: 'Mã đơn hàng', enableSorting: true, headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => <Link className="font-semibold text-primary-700 hover:underline [overflow-wrap:anywhere]"
        to={routes.orders.detail(row.original.id)}>#{row.original.orderCode}</Link>,
    },
    {
      id: 'customer', header: 'Khách tại thời điểm mua', headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => {
        const item = row.original;
        const email = item.customerSnapshotAvailable ? item.customerEmailSnapshot : null;
        const name = item.customerSnapshotAvailable ? item.customerNameSnapshot ?? 'Chưa có tên' : 'Chưa có snapshot';
        return <div className="min-w-36 max-w-52 space-y-0.5">
          <p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">{name}</p>
          {email && <Tooltip content={email} className="[overflow-wrap:anywhere]">
            <span tabIndex={0} className="max-w-44 truncate rounded text-xs text-gray-600 focus-visible:outline-primary-600">{email}</span>
          </Tooltip>}
          {canReadCustomers && item.currentCustomerProfileAvailable &&
            <Link className="block text-xs text-primary-700 hover:underline" to={routes.customers.detail(item.customerId)}>Hồ sơ hiện tại</Link>}
        </div>;
      },
    },
    {
      id: 'status', header: 'Trạng thái đơn', enableSorting: true, headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => <OrderStageBadge kind="order" status={row.original.status} />,
    },
    {
      id: 'payment', header: 'Thanh toán',
      cell: ({ row }) => <div className="grid justify-items-start gap-1">
        <OrderStageBadge kind="payment" status={row.original.paymentStatus} paymentMethod={row.original.paymentMethod} />
        {row.original.paymentMethod && <span className="text-xs text-gray-600">{orderPaymentMethod(row.original.paymentMethod)}</span>}
      </div>,
    },
    {
      id: 'fulfillment', header: 'Vận đơn',
      cell: ({ row }) => <div className="grid min-w-24 max-w-36 justify-items-start gap-1">
        <OrderStageBadge kind="shipment" status={row.original.shipmentStatus} />
        {(row.original.carrier || row.original.trackingNumber) &&
          <span className="text-xs text-gray-600 [overflow-wrap:anywhere]">
            {[row.original.carrier, row.original.trackingNumber].filter(Boolean).join(' · ')}
          </span>}
      </div>,
    },
    {
      id: 'attention', header: 'Cần xử lý', headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => {
        const { attention, attentionReason } = row.original;
        return attention ? <OrderAttention code={attention} reason={attentionReason} /> : <span className="text-gray-500">—</span>;
      },
    },
    {
      id: 'totalAmount', header: 'Giá trị', enableSorting: true, headerClassName: 'whitespace-nowrap text-right',
      className: 'whitespace-nowrap text-right tabular-nums',
      cell: ({ row }) => <span className="font-semibold text-gray-900">{formatMoney(row.original.totalAmount)}</span>,
    },
    {
      id: 'createdAt', header: 'Tạo lúc', enableSorting: true, headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => {
        const { date, time } = orderDateParts(row.original.createdAt);
        return <time dateTime={row.original.createdAt} className="block whitespace-nowrap text-sm tabular-nums text-gray-900">
          {date}{time && <span className="block text-xs text-gray-600">{time}</span>}
        </time>;
      },
    },
    {
      id: 'actions', header: 'Thao tác', headerClassName: 'whitespace-nowrap',
      cell: ({ row }) => <Link className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-line px-2.5 py-2 text-xs font-semibold hover:bg-primary-50 focus-visible:outline-primary-600"
        to={routes.orders.detail(row.original.id)} aria-label={`Chi tiết đơn ${row.original.orderCode}`}>
        Chi tiết <ArrowUpRight className="size-3.5" aria-hidden />
      </Link>,
    },
  ], [canReadCustomers]);

  return <section aria-label="Danh sách đơn hàng" className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-3 sm:p-4">
    <TableToolbar searchValue={filters.keyword ?? ''}
      onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined, page: 0 })}
      searchPlaceholder="Tìm mã đơn, tên hoặc email"
      actions={<Button variant="secondary" size="sm" onClick={onOpenFilters} leftIcon={<SlidersHorizontal className="size-4" />}>
        Bộ lọc {chips.length > 0 && <span className="rounded-full bg-primary-50 px-1.5 text-xs text-primary-700">{chips.length}</span>}
      </Button>} />
    <FilterChips chips={chips} resetLabel="Đặt lại bộ lọc" removeLabel={(label) => `Bỏ bộ lọc ${label}`}
      onRemove={(key) => onFiltersChange({ [key]: undefined, page: 0 })} onReset={clearFilters} />
    {isLoading ? <SkeletonTable rows={8} /> : isError ? <ErrorCard message={errorMessage} onRetry={onRetry} /> : <>
      <DataTable data={data?.items ?? []} columns={columns} getRowId={(row) => String(row.id)}
        sort={sort} onSortChange={onSortChange}
        emptyState={<EmptyState icon={<ShoppingBag className="size-10" />}
          title={filtered ? 'Không tìm thấy đơn hàng phù hợp' : 'Chưa có đơn hàng'}
          message={filtered ? 'Hãy thử từ khóa khác hoặc bỏ bớt bộ lọc.' : 'Đơn hàng sẽ xuất hiện khi khách đặt mua.'}
          action={filtered ? { label: 'Đặt lại bộ lọc', onClick: clearFilters } : undefined} />}
      />
      {data && data.totalItems > 0 && <Pagination pagination={data}
        onPageChange={(page) => onFiltersChange({ page })}
        onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })} />}
    </>}
  </section>;
}

export function OrderAttention({ code, reason }: { code: string; reason?: string | null }) {
  const { label, tone } = orderAttention(code);
  const Icon = code === 'READY_TO_SHIP' ? Truck : code === 'DELIVERED_AWAITING_COMPLETION' ? PackageCheck : CircleAlert;
  return <span title={reason ?? undefined} className={`inline-flex min-w-28 items-start gap-1.5 text-xs font-semibold ${tone}`}>
    <Icon className="mt-px size-3.5 shrink-0" aria-hidden />{label}
  </span>;
}
