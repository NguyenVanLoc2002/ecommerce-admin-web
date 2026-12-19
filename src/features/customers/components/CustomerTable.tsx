import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SlidersHorizontal, UsersRound, X } from 'lucide-react';
import { routes } from '@/constants/routes';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import type { AdminCustomer, AdminCustomerFilter } from '../types/customer.types';
import { membershipTierLabels } from '../types/membership.types';
import { CustomerAvatar } from './CustomerAvatar';
import { customerName } from './customerDisplay';
import { CustomerGenderBadge, CustomerStatusBadge } from './CustomerBadges';
import { customerGenderLabels, customerStatusLabels } from './customerDisplay';
import { CustomerRowActions } from './CustomerRowActions';

interface CustomerTableProps {
  data: PaginatedResponse<AdminCustomer> | undefined;
  isLoading: boolean;
  isError: boolean;
  forbidden: boolean;
  isSearching?: boolean;
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
  onRetry: () => void;
  filters: AdminCustomerFilter;
  onFiltersChange: (updates: Partial<AdminCustomerFilter>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
  onResetFilters: () => void;
  onEdit: (customer: AdminCustomer) => void;
  onStatusSaved: (customer: AdminCustomer) => void;
  onStatusConflict: (id: string) => void;
}

const number = (value: number) => value.toLocaleString('vi-VN');

export function CustomerTable({
  data, isLoading, isError, forbidden, isSearching, canWrite, recheckWrite, onRetry,
  filters, onFiltersChange, sort, onSortChange, onOpenFilters, onResetFilters,
  onEdit, onStatusSaved, onStatusConflict,
}: CustomerTableProps) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const chips = [
    { label: 'Email', value: filters.email, clear: { email: undefined } },
    { label: 'Điện thoại', value: filters.phoneNumber, clear: { phoneNumber: undefined } },
    { label: 'Tài khoản', value: filters.status && customerStatusLabels[filters.status], clear: { status: undefined } },
    { label: 'Giới tính', value: filters.gender && customerGenderLabels[filters.gender], clear: { gender: undefined } },
    { label: 'Điểm từ', value: filters.minLoyaltyPoints, clear: { minLoyaltyPoints: undefined } },
    { label: 'Điểm đến', value: filters.maxLoyaltyPoints, clear: { maxLoyaltyPoints: undefined } },
    { label: 'Ngày tạo từ', value: filters.dateFrom && formatDate(filters.dateFrom), clear: { dateFrom: undefined } },
    { label: 'Ngày tạo đến', value: filters.dateTo && formatDate(filters.dateTo), clear: { dateTo: undefined } },
    { label: 'Bản ghi', value: filters.deletedState === SoftDeleteState.DELETED
      ? 'Đã xóa' : filters.deletedState === SoftDeleteState.ALL ? 'Tất cả' : undefined,
      clear: { deletedState: SoftDeleteState.ACTIVE } },
  ].filter(({ value }) => value != null && value !== '');

  const columns: ColumnDef<AdminCustomer>[] = [
    {
      id: 'name', header: 'Khách hàng', className: 'min-w-40',
      cell: ({ row: { original: customer } }) => (
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <CustomerAvatar customer={customer} />
          <div className="min-w-0">
            <Link to={routes.customers.detail(customer.id)} state={{ customerListSearch: search }}
              onClick={(event) => event.stopPropagation()}
              className="block rounded-sm text-sm font-semibold text-primary-700 hover:underline focus-visible:outline-primary-600 [overflow-wrap:anywhere]">
              {customerName(customer)}
            </Link>
            <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">{customer.email}</p>
            <div className="mt-1 text-xs text-gray-600 lg:hidden [overflow-wrap:anywhere]">
              {customer.phoneNumber && <p>{customer.phoneNumber}</p>}
              {customer.gender && <p>{customerGenderLabels[customer.gender]}</p>}
              <time dateTime={customer.createdAt}>{formatDate(customer.createdAt)}</time>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'phoneNumber', header: 'Điện thoại', className: 'hidden lg:table-cell', headerClassName: 'hidden lg:table-cell',
      cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.phoneNumber ?? '—'}</span>,
    },
    {
      id: 'gender', header: 'Giới tính', className: 'hidden lg:table-cell', headerClassName: 'hidden lg:table-cell',
      cell: ({ row }) => <CustomerGenderBadge gender={row.original.gender} />,
    },
    {
      id: 'status', header: 'Tài khoản', enableSorting: true,
      cell: ({ row }) => <div className="flex flex-col items-start gap-1">
        <CustomerStatusBadge status={row.original.status} />
        {row.original.isDeleted && <Badge variant="default" className="whitespace-nowrap">Đã xóa bản ghi</Badge>}
      </div>,
    },
    {
      id: 'loyaltyPoints', header: 'Điểm khả dụng', enableSorting: true,
      headerClassName: 'whitespace-nowrap text-right', className: 'text-right',
      cell: ({ row: { original } }) => <div className="min-w-0">
        <p className="whitespace-nowrap font-semibold tabular-nums text-ink">{number(original.membership?.availablePoints ?? original.loyaltyPoints)}</p>
        <p className="whitespace-nowrap text-xs text-gray-600">{original.membership ? membershipTierLabels[original.membership.tier] : 'Chưa rõ hạng'}</p>
      </div>,
    },
    {
      id: 'createdAt', header: 'Ngày tạo', enableSorting: true,
      cell: ({ row }) => <time dateTime={row.original.createdAt} className="whitespace-nowrap text-xs tabular-nums text-gray-600">{formatDateTime(row.original.createdAt)}</time>,
    },
    {
      id: 'actions', header: () => <span className="sr-only">Thao tác</span>,
      // Anchor the visually hidden header inside the scrolling table. Otherwise the
      // absolute span contributes to document overflow when its column is clipped.
      headerClassName: 'relative w-14 px-2', className: 'w-14 px-2',
      cell: ({ row }) => (
        <CustomerRowActions customer={row.original} canWrite={canWrite} recheckWrite={recheckWrite}
          listSearch={search} onEdit={onEdit} onStatusSaved={onStatusSaved} onStatusConflict={onStatusConflict} />
      ),
    },
  ];

  if (forbidden) return <ErrorCard message="Bạn không có quyền xem danh sách khách hàng." />;

  return (
    <section aria-label="Danh sách khách hàng" className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
      <div className="space-y-3 border-b border-line px-4 py-3">
        <h2 className="text-base font-bold text-ink">Danh sách khách hàng</h2>
        <TableToolbar
          searchValue={filters.keyword ?? ''}
          onSearchChange={(keyword) => onFiltersChange({ keyword: keyword || undefined, page: 0 })}
          searchPlaceholder="Tìm tên, email hoặc điện thoại"
          isSearching={isSearching}
          actions={<Button variant="secondary" size="sm" onClick={onOpenFilters}
            leftIcon={<SlidersHorizontal className="size-4" aria-hidden />}>
            Bộ lọc {chips.length > 0 && <Badge variant="primary">{chips.length}</Badge>}
          </Button>}
        />
        {chips.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-2" aria-label="Bộ lọc đang áp dụng">
            {chips.map(({ label, value, clear }) => (
              <button key={label} type="button" aria-label={`Bỏ lọc ${label}: ${value}`}
                onClick={() => onFiltersChange({ ...clear, page: 0 })}
                className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 hover:bg-primary-100 focus-visible:outline-primary-600">
                <span className="min-w-0 text-left [overflow-wrap:anywhere]">{label}: {value}</span><X className="size-3 shrink-0" aria-hidden />
              </button>
            ))}
            <Button size="sm" variant="ghost" onClick={onResetFilters}>Đặt lại bộ lọc</Button>
          </div>
        )}
      </div>
      {isLoading ? (
        <div role="status" aria-label="Đang tải danh sách khách hàng" className="p-3"><SkeletonTable rows={8} /></div>
      ) : isError ? (
        <div className="p-3"><ErrorCard message="Không tải được danh sách khách hàng." onRetry={onRetry} /></div>
      ) : (
        <>
          <div className="min-w-0 overflow-x-auto focus-visible:outline-primary-600" tabIndex={0} role="region" aria-label="Bảng khách hàng cuộn ngang">
            <DataTable
              className="min-w-[560px] rounded-none border-0"
              data={data?.items ?? []} columns={columns} getRowId={(row) => row.id}
              sort={sort} onSortChange={onSortChange}
              onRowClick={(customer) => navigate(routes.customers.detail(customer.id), { state: { customerListSearch: search } })}
              emptyState={<EmptyState icon={<UsersRound className="size-10" />} title="Không tìm thấy khách hàng"
                message="Thử thay đổi bộ lọc để tìm tài khoản." />}
            />
          </div>
          {data && data.totalItems > 0 && (
            <Pagination pagination={data}
              onPageChange={(page) => onFiltersChange({ page })}
              onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })} />
          )}
        </>
      )}
    </section>
  );
}
