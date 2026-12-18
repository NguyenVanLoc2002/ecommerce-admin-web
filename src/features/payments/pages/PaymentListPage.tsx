import { useState } from 'react';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { AppError } from '@/shared/types/api.types';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { usePayments } from '../hooks/usePayments';
import { PaymentTable } from '../components/PaymentTable';
import { PaymentFiltersDrawer } from '../components/PaymentFiltersDrawer';
import type { PaymentListParams } from '../types/payment.types';

const DEFAULT_FILTERS: PaymentListParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  orderCode: undefined,
  method: undefined,
  status: undefined,
  dateFrom: undefined,
  dateTo: undefined,
};

export function PaymentListPage() {
  const [filters, setFilters, resetFilters] = useTableFilters<PaymentListParams>(DEFAULT_FILTERS);
  const sort = parseSortParam(filters.sort);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debouncedOrderCode = useDebounce(filters.orderCode ?? '', 300);
  const queryParams: PaymentListParams = { ...filters, orderCode: debouncedOrderCode || undefined };

  const access = useStaffSessionPermissions();
  const allowed = !access.isError && access.data?.active === true
    && access.data.permissions.some((grant) => grant.code === 'payment.read' && grant.allowed);
  const { data, isLoading, isError, error, refetch } = usePayments(queryParams, allowed);
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';

  const handleSortChange = (newSort: SortState) => {
    setFilters({ sort: buildSortParam(newSort), page: 0 });
  };

  const handleFiltersApply = (updates: Partial<PaymentListParams>) => {
    setFilters({ ...updates, page: 0 });
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 px-4 py-5 sm:px-6" data-frame="IND-EX-PAY-001">
        <PageHeader
          title="Thanh toán"
          description="Theo dõi khoản thu, trạng thái giao dịch và đơn hàng liên kết."
        />

        {access.isError ? <ErrorCard message="Không xác minh được quyền thanh toán." onRetry={() => void access.refetch()} />
          : (!access.isPending && !allowed) || forbidden ? <ErrorCard message="Bạn không có quyền xem thanh toán." />
          : <PaymentTable
          data={data}
          isLoading={access.isPending || isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onOpenFilters={() => setFiltersOpen(true)}
          onResetFilters={resetFilters}
        />}
      </div>

      <PaymentFiltersDrawer
        open={filtersOpen && allowed && !forbidden}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onApply={handleFiltersApply}
        onReset={resetFilters}
      />
    </AdminLayout>
  );
}
