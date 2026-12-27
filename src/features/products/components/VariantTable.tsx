import { useMemo } from 'react';
import { Layers } from 'lucide-react';
import { DataTable } from '@/shared/components/table/DataTable';
import { Badge } from '@/shared/components/ui/Badge';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { formatMoney } from '@/shared/utils/formatMoney';
import { resolveSoftDeleteState } from '@/shared/utils/softDelete';
import type { ColumnDef } from '@/shared/components/table/types';
import { SoftDeleteState, type SoftDeleteState as SoftDeleteStateValue } from '@/shared/types/api.types';
import type { ProductMedia, ProductVariant } from '../types/product.types';
import { VariantRowActions } from './VariantRowActions';
import { VariantMediaPreview } from './VariantMediaPreview';
import { getVariantMedia } from '../utils/productMedia';

interface VariantTableProps {
  productId: string;
  variants: ProductVariant[];
  productMedia?: ProductMedia[];
  deletedState: SoftDeleteStateValue;
  onEdit: (variant: ProductVariant) => void;
  onAddNew: () => void;
}

export function VariantTable({
  productId,
  variants,
  productMedia = [],
  deletedState,
  onEdit,
  onAddNew,
}: VariantTableProps) {
  const columns = useMemo<ColumnDef<ProductVariant>[]>(
    () => [
      {
        id: 'sku',
        header: 'SKU',
        cell: ({ row }) => (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <span className="font-mono text-xs">{row.original.sku}</span>
            <CopyValueButton value={row.original.sku} label="Sao chép SKU" copiedLabel="Đã sao chép SKU" className="[&>span]:sr-only" />
          </div>
        ),
      },
      {
        id: 'name',
        header: 'Tên',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-semibold text-gray-900">{row.original.variantName}</p>
            {(row.original.attributes ?? []).length > 0 && (
              <p className="text-xs text-gray-400">
                {row.original.attributes
                  .map(
                    ({ attributeName, displayValue, value }) =>
                      `${attributeName}: ${displayValue ?? value}`,
                  )
                  .join(', ')}
              </p>
            )}
          </div>
        ),
      },
      {
        id: 'price',
        header: 'Giá',
        className: 'text-right tabular-nums whitespace-nowrap',
        headerClassName: 'text-right [&>span]:justify-end [&>span]:w-full',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-semibold text-gray-900 tabular-nums">Giá gốc · {formatMoney(row.original.basePrice)}</p>
            {row.original.salePrice != null && (
              <p className="text-xs text-success-600 tabular-nums">Giá bán · {formatMoney(row.original.salePrice)}</p>
            )}
            {row.original.compareAtPrice != null && (
              <p className="text-xs text-muted">Giá so sánh · {formatMoney(row.original.compareAtPrice)}</p>
            )}
          </div>
        ),
      },
      {
        id: 'media',
        header: 'Hình ảnh và video',
        cell: ({ row }) => (
          <VariantMediaPreview media={getVariantMedia(productMedia, row.original.id)} />
        ),
      },
      {
        id: 'recordStatus',
        header: 'Bản ghi',
        cell: ({ row }) => {
          const deleted = resolveSoftDeleteState(row.original, deletedState);
          if (deleted === undefined) return <span aria-label="Chưa có dữ liệu">—</span>;
          return <Badge variant={deleted ? 'danger' : 'default'} dot>{deleted ? 'Đã xóa' : 'Chưa xóa'}</Badge>;
        },
      },
      {
        id: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <StatusBadge type="variant" status={row.original.status} label={row.original.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'} />
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        className: 'w-12',
        cell: ({ row }) => (
          <VariantRowActions
            productId={productId}
            variant={row.original}
            onEdit={onEdit}
          />
        ),
      },
    ],
    [deletedState, productId, productMedia, onEdit],
  );

  return (
    <DataTable
      className="rounded-none border-0 border-t"
      data={variants}
      columns={columns}
      getRowId={(row) => String(row.id)}
      emptyState={
        <EmptyState
          icon={<Layers className="h-10 w-10" />}
          title={
            deletedState === SoftDeleteState.DELETED
              ? 'Chưa có biến thể đã xóa'
              : deletedState === SoftDeleteState.ALL
                ? 'Chưa có biến thể'
                : 'Không có biến thể hoạt động'
          }
          message={
            deletedState === SoftDeleteState.DELETED
              ? 'Biến thể đã xóa sẽ xuất hiện ở đây.'
              : 'Thêm biến thể để khách có thể chọn kích cỡ hoặc màu sắc.'
          }
          action={{ label: 'Thêm biến thể', onClick: onAddNew }}
        />
      }
    />
  );
}
