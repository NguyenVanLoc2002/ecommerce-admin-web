import { useState } from 'react';
import { Link } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { AppError } from '@/shared/types/api.types';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { useOrders } from '../hooks/useOrders';
import { OrderTable } from '../components/OrderTable';
import { OrderFiltersDrawer } from '../components/OrderFiltersDrawer';
import type { OrderListParams } from '../types/order.types';

const DEFAULT_FILTERS: OrderListParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  customerId: undefined,
  status: undefined,
  paymentStatus: undefined,
  keyword: undefined,
  paymentMethod: undefined,
  shipmentStatus: undefined,
  createdFrom: undefined,
  createdTo: undefined,
};

export function OrderListPage() {
  const permission = useStaffSessionPermissions();
  const grants = permission.isSuccess && permission.data.active ? permission.data.permissions : [];
  const canViewReturns = grants.some(({ code, allowed }) => code === 'return.read' && allowed);
  const canReadCustomers = grants.some(({ code, allowed }) => code === 'customer.read' && allowed);
  const [filters, setFilters, resetFilters] = useTableFilters<OrderListParams>(DEFAULT_FILTERS);
  const sort = parseSortParam(filters.sort);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debouncedKeyword = useDebounce(filters.keyword ?? '', 300);
  const queryParams: OrderListParams = {
    ...filters,
    keyword: debouncedKeyword || undefined,
  };

  const { data, isLoading, isError, error, refetch } = useOrders(queryParams);

  const handleSortChange = (newSort: SortState) => {
    setFilters({ sort: buildSortParam(newSort), page: 0 });
  };

  const handleFiltersApply = (updates: Partial<OrderListParams>) => {
    setFilters({ ...updates, page: 0 });
  };

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 p-4 sm:space-y-5 sm:p-6">
        <PageHeader
          title="Đơn hàng"
          actions={canViewReturns ? <Link className="inline-flex rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50" to={routes.orders.returns}>Yêu cầu đổi trả</Link> : undefined}
          description="Theo dõi trạng thái và việc cần xử lý của từng đơn."
        />

        <OrderTable
          data={data}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onOpenFilters={() => setFiltersOpen(true)}
          canReadCustomers={canReadCustomers}
          errorMessage={error instanceof AppError && error.code === 'FORBIDDEN' ? 'Bạn không có quyền xem đơn hàng.' : undefined}
        />
      </div>

      <OrderFiltersDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onApply={handleFiltersApply}
        onReset={resetFilters}
      />
    </AdminLayout>
  );
}
