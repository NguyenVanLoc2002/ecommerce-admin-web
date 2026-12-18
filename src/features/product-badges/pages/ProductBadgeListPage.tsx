import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { DataTable } from '@/shared/components/table/DataTable';
import type { ColumnDef } from '@/shared/components/table/types';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { useProductBadges } from '../hooks/useProductBadges';
import type { ProductBadge } from '../services/productBadgeService';

const columns: ColumnDef<ProductBadge>[] = [
  {
    id: 'name',
    header: 'Nhãn',
    className: 'min-w-36',
    cell: ({ row }) => (
      <Link className="break-words font-semibold text-primary-700 hover:underline" to={routes.productBadges.edit(row.original.id)}>
        {row.original.label}
      </Link>
    ),
  },
  { id: 'code', header: 'Mã', cell: ({ row }) => row.original.code },
  { id: 'priority', header: 'Ưu tiên', cell: ({ row }) => row.original.priority },
  {
    id: 'active',
    header: 'Trạng thái',
    cell: ({ row }) => (
      <Badge variant={row.original.active ? 'success' : 'default'}>
        {row.original.active ? 'Đang sử dụng' : 'Ngừng sử dụng'}
      </Badge>
    ),
  },
];

export function ProductBadgeListPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const records = useProductBadges(page);

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title="Nhãn sản phẩm"
          actions={<Button onClick={() => navigate(routes.productBadges.create)} leftIcon={<Plus className="size-4" aria-hidden />}>Tạo nhãn</Button>}
        />
        <div className="min-w-0 rounded-lg border border-line bg-surface">
          {records.isPending && <div className="p-4"><SkeletonTable /></div>}
          {records.isError && <div className="p-4"><ErrorCard onRetry={() => void records.refetch()} /></div>}
          {records.data && (
            <>
              <DataTable
                className="rounded-none border-0"
                data={records.data.items}
                columns={columns}
                getRowId={(record) => record.id}
                emptyState={<EmptyState title="Chưa có nhãn" />}
              />
              <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
                <p className="text-sm text-muted">{records.data.totalItems} kết quả</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</Button>
                  <Button size="sm" variant="secondary" disabled={!records.data.hasNext} onClick={() => setPage(page + 1)}>Trang sau</Button>
                </div>
              </nav>
            </>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
