import { Drawer } from '@/shared/components/ui/Drawer';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, SlidersHorizontal } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { auditLabel } from '../auditLabels';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatDateTimeSeconds } from '@/shared/utils/formatDate';
import { routes } from '@/constants/routes';
import type { ColumnDef, SortState } from '@/shared/components/table/types';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { AuditLog, AuditLogListParams } from '../types/auditLog.types';
import { AuditLogChangesCell } from './AuditLogChangesCell';

function AuditDetail({ entry }: { entry: AuditLog }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Xem chi tiết
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="Chi tiết nhật ký">
        <div className="space-y-4 [overflow-wrap:anywhere]">
          <h3 className="font-semibold">{getEntityLabel(entry.entityType)}</h3>
          <p>Người thực hiện — {entry.actor || 'Chưa có thông tin'}</p>
          <p>Thời điểm — {formatDateTimeSeconds(entry.createdAt)}</p>
          <p>Đối tượng — {entry.entityId ?? '—'}</p>
          <AuditLogChangesCell details={entry.details} />
          <details>
            <summary className="cursor-pointer font-medium">Dữ liệu kỹ thuật</summary>
            <pre className="mt-2 whitespace-pre-wrap break-all rounded-lg bg-gray-50 p-3 text-xs">
              {JSON.stringify(entry, null, 2)}
            </pre>
          </details>
        </div>
      </Drawer>
    </>
  );
}

function buildEntityHref(entityType: string, entityId: string): string | null {
  switch (entityType) {
    case 'ORDER':
      return routes.orders.detail(entityId);
    case 'PRODUCT':
      return routes.products.detail(entityId);
    case 'VOUCHER':
      return routes.vouchers.edit(entityId);
    case 'PAYMENT':
      return routes.payments.detail(entityId);
    default:
      return null;
  }
}

function getEntityLabel(entityType: string): string {
  switch (entityType) {
    case 'USER':
      return 'Nhân viên';
    case 'CARRIER':
      return 'Nhà vận chuyển';
    case 'WAREHOUSE':
      return 'Kho hàng';
    case 'PROMOTION':
      return 'Khuyến mãi';
    case 'ORDER':
      return 'Đơn hàng';
    case 'PRODUCT':
      return 'Sản phẩm';
    case 'VOUCHER':
      return 'Mã giảm giá';
    case 'PAYMENT':
      return 'Thanh toán';
    default:
      return 'Bản ghi';
  }
}

function getEntityActionLabel(entityType: string): string {
  switch (entityType) {
    case 'ORDER':
      return 'Xem đơn';
    case 'PRODUCT':
      return 'Xem sản phẩm';
    case 'VOUCHER':
      return 'Xem mã giảm giá';
    case 'PAYMENT':
      return 'Xem thanh toán';
    default:
      return 'Mở bản ghi';
  }
}

interface AuditLogTableProps {
  data: PaginatedResponse<AuditLog> | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: AuditLogListParams;
  onFiltersChange: (updates: Partial<AuditLogListParams>) => void;
  sort: SortState | undefined;
  onSortChange: (sort: SortState) => void;
  onOpenFilters: () => void;
}

const hasActiveFilters = (filters: AuditLogListParams) =>
  filters.action !== undefined ||
  filters.entityType !== undefined ||
  filters.entityId !== undefined ||
  filters.actor !== undefined ||
  filters.fromDate !== undefined ||
  filters.toDate !== undefined;

export function AuditLogTable({
  data,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  onOpenFilters,
}: AuditLogTableProps) {
  const navigate = useNavigate();

  const columns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        id: 'createdAt',
        header: 'Thời điểm',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs tabular-nums text-gray-500">
            {formatDateTimeSeconds(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'action',
        header: 'Thao tác',
        cell: ({ row }) => (
          <span className="text-sm font-medium text-indigo-700">
            {auditLabel(row.original.action)}
          </span>
        ),
      },
      {
        id: 'entity',
        header: 'Đối tượng',
        cell: ({ row }) => {
          const { entityType, entityId } = row.original;
          const href = entityId ? buildEntityHref(entityType, entityId) : null;

          return (
            <div className="flex flex-col">
              <span className="text-xs font-medium uppercase tracking-wide text-gray-400">
                {entityType}
              </span>
              <span className="text-sm font-medium text-gray-900">
                {entityId ? getEntityLabel(entityType) : 'Chưa có thông tin'}
              </span>
              <div className="mt-1 flex items-center gap-2">
                {entityId && href && (
                  <button
                    type="button"
                    onClick={() => navigate(href)}
                    className="text-left text-xs font-medium text-primary-600 hover:text-primary-700 hover:underline"
                  >
                    {getEntityActionLabel(entityType)}
                  </button>
                )}
                {entityId && <CopyValueButton value={entityId} label="Sao chép ID" />}
              </div>
            </div>
          );
        },
      },
      {
        id: 'actor',
        header: 'Người thực hiện',
        cell: ({ row }) => (
          <span className="text-sm text-gray-700">{row.original.actor || '-'}</span>
        ),
      },
      {
        id: 'details',
        header: 'Chi tiết',
        className: 'min-w-[200px] max-w-[400px]',
        cell: ({ row }) => <AuditDetail entry={row.original} />,
      },
    ],
    [navigate],
  );

  if (isLoading) return <SkeletonTable rows={10} />;
  if (isError) return <ErrorCard onRetry={onRetry} />;

  const activeFilters = hasActiveFilters(filters);

  return (
    <div className="space-y-4">
      <TableToolbar
        filters={
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenFilters}
            leftIcon={<SlidersHorizontal className="h-4 w-4" />}
          >
            Bộ lọc
            {activeFilters && (
              <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white">
                !
              </span>
            )}
          </Button>
        }
      />

      <DataTable
        data={data?.items ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        sort={sort}
        onSortChange={onSortChange}
        emptyState={
          <EmptyState
            icon={<ClipboardList className="h-10 w-10" />}
            title="Chưa có nhật ký"
            message={
              activeFilters
                ? 'Không có kết quả phù hợp.'
                : 'Các thao tác quản trị sẽ hiển thị tại đây.'
            }
          />
        }
      />

      {data && data.totalPages > 1 && (
        <Pagination
          pagination={data}
          onPageChange={(page) => onFiltersChange({ page })}
          onPageSizeChange={(size) => onFiltersChange({ size })}
        />
      )}
    </div>
  );
}
