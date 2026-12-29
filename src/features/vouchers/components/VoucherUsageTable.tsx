import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { DataTable } from '@/shared/components/table/DataTable';
import { Pagination } from '@/shared/components/table/Pagination';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDateTime } from '@/shared/utils/formatDate';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import { routes } from '@/constants/routes';
import type { ColumnDef } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { VoucherUsage } from '../types/voucher.types';
import { classifyVoucherWriteError, voucherReadError } from '../lib/voucherModel';

interface VoucherUsageTableProps {
  data: PaginatedResponse<VoucherUsage> | undefined;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  sort: string;
  onSortChange: (sort: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  canOpenOrder: boolean;
  canOpenCustomer: boolean;
}

function LinkedRecord({ id, href, type }: { id: string; href?: string; type: string }) {
  if (!id) return <span>—</span>;
  const className = 'block max-w-48 break-words [overflow-wrap:anywhere] text-xs';
  return href ? (
    <Link to={href} className={`${className} font-medium text-primary-700 hover:underline`} aria-label={`Xem ${type} ${id}`}>{id}</Link>
  ) : <span className={className}>{id}</span>;
}

export function VoucherUsageTable({
  data, isLoading, error, onRetry, sort, onSortChange, onPageChange, onPageSizeChange, canOpenOrder, canOpenCustomer,
}: VoucherUsageTableProps) {
  const columns = useMemo<ColumnDef<VoucherUsage>[]>(
    () => [
      {
        id: 'orderId',
        header: 'Mã đơn hàng',
        headerClassName: 'max-sm:px-2',
        className: 'min-w-24 max-sm:px-2 sm:min-w-28',
        cell: ({ row: { original } }) => <LinkedRecord id={original.orderId} type="đơn hàng"
          href={original.orderId && canOpenOrder ? routes.orders.detail(original.orderId) : undefined} />,
      },
      {
        id: 'customerId',
        header: 'Mã khách hàng',
        headerClassName: 'max-sm:px-2',
        className: 'min-w-24 max-sm:px-2 sm:min-w-28',
        cell: ({ row: { original } }) => <LinkedRecord id={original.customerId} type="khách hàng"
          href={original.customerId && canOpenCustomer ? routes.customers.detail(original.customerId) : undefined} />,
      },
      {
        id: 'usedAt',
        sortField: 'createdAt',
        header: 'Thời điểm dùng',
        enableSorting: true,
        headerClassName: 'max-sm:px-2',
        className: 'min-w-20 max-sm:px-2 sm:min-w-24',
        cell: ({ row }) => <time className="text-xs text-muted">{formatDateTime(row.original.usedAt)}</time>,
      },
      {
        id: 'discountAmount',
        header: 'Đã giảm',
        // Keep the historical amount on screen while the other columns scroll on mobile.
        headerClassName: 'text-right whitespace-nowrap max-sm:sticky max-sm:right-0 max-sm:z-[1] max-sm:bg-gray-50 max-sm:px-2',
        className: 'text-right whitespace-nowrap font-semibold tabular-nums max-sm:sticky max-sm:right-0 max-sm:z-[1] max-sm:bg-white max-sm:px-2',
        cell: ({ row }) => <span data-historical-discount>{formatMoney(row.original.discountAmount)}</span>,
      },
    ],
    [canOpenOrder, canOpenCustomer],
  );

  if (isLoading) return <SkeletonTable rows={6} />;
  if (error) {
    const kind = classifyVoucherWriteError(error);
    return <ErrorCard message={voucherReadError(error)} onRetry={kind === 'missing' || kind === 'forbidden' ? undefined : onRetry} />;
  }

  return (
    <div className="min-w-0 space-y-3">
      <div role="region" aria-label="Bảng lịch sử sử dụng mã giảm giá" tabIndex={0}
        className="min-w-0 max-w-full overflow-x-auto rounded-lg focus-visible:outline-primary-600">
        <DataTable
          className="!overflow-visible"
          data={data?.items ?? []}
          columns={columns}
          getRowId={(row) => row.id}
          sort={parseSortParam(sort)}
          onSortChange={(next) => onSortChange(buildSortParam(next))}
          emptyState={<EmptyState icon={null} title="Chưa có lượt sử dụng" message="Mã này chưa được áp dụng cho đơn hàng nào." />}
        />
      </div>
      {data && <Pagination pagination={data} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} />}
    </div>
  );
}
