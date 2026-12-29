import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, SlidersHorizontal, Ticket } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { TableToolbar } from '@/shared/components/table/TableToolbar';
import { Pagination } from '@/shared/components/table/Pagination';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Badge } from '@/shared/components/ui/Badge';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDate } from '@/shared/utils/formatDate';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import { toast } from '@/shared/stores/uiStore';
import { routes } from '@/constants/routes';
import type { ColumnDef } from '@/shared/components/table/types';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import type { Voucher, VoucherListParams } from '../types/voucher.types';
import { VoucherRowActions } from './VoucherRowActions';
import { classifyVoucherWriteError, voucherDiscount, voucherEffect, voucherReadError, VOUCHER_ACTIVE_OPTIONS } from '../lib/voucherModel';

interface VoucherTableProps {
  data: PaginatedResponse<Voucher> | undefined;
  isLoading: boolean;
  isFetching?: boolean;
  error: Error | null;
  onRetry: () => void;
  filters: VoucherListParams;
  onFiltersChange: (updates: Partial<VoucherListParams>) => void;
  onOpenFilters: () => void;
  onReset: () => void;
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
  onReconcile: () => Promise<boolean>;
}

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code);
    toast.success('Đã sao chép mã giảm giá.');
  } catch {
    toast.warning('Không sao chép được tự động. Hãy chọn và sao chép mã.');
  }
}

export function VoucherTable({
  data, isLoading, isFetching, error, onRetry, filters, onFiltersChange, onOpenFilters, onReset, canWrite, recheckWrite, onReconcile,
}: VoucherTableProps) {
  const tableRegion = useRef<HTMLDivElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const [deleted, setDeleted] = useState<{ id: string; index: number }>();

  useEffect(() => {
    if (!deleted || isLoading || isFetching) return;
    // The mutation can resolve before the refetch reaches this render.
    if (filters.deletedState === SoftDeleteState.ACTIVE && data?.items.some(({ id }) => id === deleted.id)) return;
    // The server may return an empty, out-of-range page after the final row
    // is deleted. Keep the focus target until the replacement page settles.
    if (data && !error && !data.items.length && data.totalPages > 0 && filters.page >= data.totalPages) {
      onFiltersChange({ page: data.totalPages - 1 });
      return;
    }
    setDeleted(undefined);
    // A surviving opener is handled by the dialog. Do not steal focus from
    // a user who moved elsewhere while the refetch was in flight.
    if (!data || error || document.activeElement !== document.body) return;
    const rows = data.items;
    const order = [...rows.slice(deleted.index), ...rows.slice(0, deleted.index).reverse()];
    const buttons = Array.from(tableRegion.current?.querySelectorAll<HTMLButtonElement>('[data-voucher-action]') ?? []);
    const actions = new Map(buttons.map((button) => [button.dataset.voucherAction, button]));
    const next = order.find(({ id }) => actions.has(id));
    const target = actions.get(deleted.id) ?? (next && actions.get(next.id));
    (target ?? (data.totalItems === 0 ? filterButton.current : tableRegion.current))?.focus();
  }, [data, deleted, error, filters.deletedState, filters.page, isFetching, isLoading, onFiltersChange]);

  const activeFilters: Array<[keyof VoucherListParams, string]> = [];
  if (filters.code) activeFilters.push(['code', `Mã: ${filters.code}`]);
  if (filters.promotionId) activeFilters.push(['promotionId', `ID khuyến mãi: ${filters.promotionId}`]);
  if (filters.active !== undefined) activeFilters.push(['active', filters.active ? 'Bật' : 'Tắt']);
  if (filters.dateFrom) activeFilters.push(['dateFrom', `Bắt đầu từ ${formatDate(filters.dateFrom)}`]);
  if (filters.dateTo) activeFilters.push(['dateTo', `Kết thúc đến ${formatDate(filters.dateTo)}`]);
  if (filters.deletedState && filters.deletedState !== SoftDeleteState.ACTIVE) {
    activeFilters.push(['deletedState', filters.deletedState === SoftDeleteState.DELETED ? 'Đã xóa' : 'Tất cả bản ghi']);
  }

  const columns = useMemo<ColumnDef<Voucher>[]>(
    () => [
      {
        id: 'code', header: 'Mã giảm giá', enableSorting: true,
        cell: ({ row }) => {
          const { id, code } = row.original;
          const isLive = resolveSoftDeleteState(row.original, filters.deletedState) === false;
          const textClass = 'max-w-44 break-words [overflow-wrap:anywhere] font-mono text-sm font-semibold';
          return (
            <div className="flex min-w-32 items-center gap-1">
              {isLive ? (
                <Link to={canWrite ? routes.vouchers.edit(id) : routes.vouchers.usages(id)} className={`${textClass} text-primary-700 hover:underline`}>{code}</Link>
              ) : <span className={textClass}>{code}</span>}
              <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" aria-label={`Sao chép mã ${code}`}
                onClick={() => void copyCode(code)}><Copy className="size-3.5" aria-hidden /></Button>
            </div>
          );
        },
      },
      {
        id: 'promotion', header: 'Khuyến mãi',
        cell: ({ row }) => <span className="block min-w-24 max-w-44 break-words [overflow-wrap:anywhere]">{row.original.promotionName}</span>,
      },
      {
        id: 'discount', header: 'Mức giảm', headerClassName: 'text-right whitespace-nowrap', className: 'text-right whitespace-nowrap tabular-nums',
        cell: ({ row: { original } }) => (
          <div className="space-y-0.5">
            <p className="font-semibold">{voucherDiscount(original)}</p>
            {original.discountType === 'PERCENTAGE' && original.maxDiscountAmount != null && (
              <p className="text-xs text-muted">Tối đa {formatMoney(original.maxDiscountAmount)}</p>
            )}
            {original.minimumOrderAmount != null && <p className="text-xs text-muted">Đơn từ {formatMoney(original.minimumOrderAmount)}</p>}
          </div>
        ),
      },
      {
        id: 'record', header: 'Bản ghi', headerClassName: 'whitespace-nowrap',
        cell: ({ row }) => {
          const deleted = resolveSoftDeleteState(row.original, filters.deletedState);
          return deleted == null ? <span className="text-xs text-muted">Chưa rõ</span>
            : <Badge variant={deleted ? 'danger' : 'default'}>{deleted ? 'Đã xóa' : 'Chưa xóa'}</Badge>;
        },
      },
      {
        id: 'usageCount', header: 'Đã dùng', headerClassName: 'whitespace-nowrap', enableSorting: true,
        cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.usageCount} / {row.original.usageLimit ?? '∞'}</span>,
      },
      {
        id: 'startDate', header: 'Hiệu lực', enableSorting: true,
        cell: ({ row }) => (
          <div className="space-y-0.5 whitespace-nowrap text-xs text-muted">
            <p>{formatDate(row.original.startDate)}</p><p>đến {formatDate(row.original.endDate)}</p>
          </div>
        ),
      },
      {
        id: 'active', header: 'Trạng thái', headerClassName: 'whitespace-nowrap',
        cell: ({ row }) => (
          <div className="min-w-24 space-y-0.5">
            <Badge variant={row.original.active ? 'success' : 'default'}>{row.original.active ? 'Bật' : 'Tắt'}</Badge>
            {resolveSoftDeleteState(row.original, filters.deletedState) === false && <p className="text-xs text-muted">{voucherEffect(row.original)}</p>}
          </div>
        ),
      },
      {
        id: 'actions', header: 'Thao tác', headerClassName: 'whitespace-nowrap', className: 'w-16 text-center',
        cell: ({ row }) => resolveSoftDeleteState(row.original, filters.deletedState) === false
          ? <VoucherRowActions voucher={row.original} canWrite={canWrite} recheckWrite={recheckWrite} onReconcile={onReconcile}
            onDeleted={(id) => setDeleted({ id, index: row.index })} />
          : <span className="text-muted">—</span>,
      },
    ],
    [canWrite, filters.deletedState, onReconcile, recheckWrite],
  );

  if (error && classifyVoucherWriteError(error) === 'forbidden') return <ErrorCard message={voucherReadError(error)} />;

  return (
    <div className="min-w-0 space-y-4">
      <TableToolbar
        searchValue={filters.code ?? ''}
        onSearchChange={(code) => onFiltersChange({ code: code || undefined, page: 0 })}
        searchPlaceholder="Tìm mã giảm giá…"
        filters={<Select aria-label="Lọc trạng thái bật/tắt" options={VOUCHER_ACTIVE_OPTIONS}
          value={filters.active == null ? '' : String(filters.active)}
          onChange={(event) => onFiltersChange({ active: event.target.value ? event.target.value === 'true' : undefined, page: 0 })} />}
        actions={
          <Button ref={filterButton} variant="secondary" type="button" size="sm" onClick={onOpenFilters} leftIcon={<SlidersHorizontal className="size-4" aria-hidden />}>
            Bộ lọc{activeFilters.length ? ` (${activeFilters.length})` : ''}
          </Button>
        }
      />
      {activeFilters.length > 0 && <div className="flex min-w-0 flex-wrap gap-2" aria-label="Bộ lọc đang dùng">
        {activeFilters.map(([field, label]) => (
          <Button key={field} size="sm" variant="secondary" type="button" className="h-auto min-h-8 max-w-full whitespace-normal [overflow-wrap:anywhere]"
            aria-label={`Bỏ lọc ${label}`} onClick={() => onFiltersChange({ [field]: undefined, page: 0 })}>{label} ×</Button>
        ))}
        <Button size="sm" variant="link" type="button" onClick={onReset}>Xóa bộ lọc</Button>
      </div>}
      {filters.deletedState === SoftDeleteState.ALL && <p className="text-xs text-muted">
        API không trả trạng thái xóa từng dòng trong chế độ tất cả. Chọn “Chưa xóa” để mở bản ghi và thao tác.
      </p>}
      <p className="text-xs text-muted">Khả năng áp dụng mã phụ thuộc vào trạng thái, chương trình khuyến mãi và đơn hàng.</p>
      {isLoading && <SkeletonTable rows={8} />}
      {error && <ErrorCard message={voucherReadError(error)} onRetry={onRetry} />}
      {!isLoading && !error && (
        <div ref={tableRegion} role="region" aria-label="Bảng danh sách mã giảm giá" tabIndex={0}
          className="min-w-0 max-w-full overflow-x-auto rounded-lg focus-visible:outline-primary-600">
          <DataTable
            className="!overflow-visible"
            data={data?.items ?? []}
            columns={columns}
            getRowId={(row) => row.id}
            sort={parseSortParam(filters.sort)}
            onSortChange={(sort) => onFiltersChange({ sort: buildSortParam(sort), page: 0 })}
            emptyState={
              <EmptyState
                icon={<Ticket className="h-10 w-10" aria-hidden />}
                title={activeFilters.length ? 'Không có kết quả phù hợp' : 'Chưa có mã giảm giá'}
                message={activeFilters.length ? 'Thử thay đổi điều kiện lọc.' : 'Mã đã tạo sẽ xuất hiện tại đây.'}
              />
            }
          />
        </div>
      )}
      {data && !error && <Pagination pagination={data}
        onPageChange={(page) => onFiltersChange({ page })}
        onPageSizeChange={(size) => onFiltersChange({ size, page: 0 })} />}
    </div>
  );
}
