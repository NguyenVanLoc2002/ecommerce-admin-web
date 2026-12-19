import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { routes } from '@/constants/routes';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { useShipments } from '../hooks/useShipments';
import { ShipmentTable } from '../components/ShipmentTable';
import { ShipmentFiltersDrawer } from '../components/ShipmentFiltersDrawer';
import type { ShipmentListParams } from '../types/shipment.types';

const DEFAULT_FILTERS: ShipmentListParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  orderId: undefined,
  orderCode: undefined,
  carrier: undefined,
  carrierId: undefined,
  status: undefined,
  dateFrom: undefined,
  dateTo: undefined,
};

export function ShipmentListPage() {
  const navigate = useNavigate();
  const { data: access } = useStaffSessionPermissions();
  const allows = (code: string) => access?.active === true && access.permissions.some((grant) => grant.code === code && grant.allowed);
  const canCreateShipment = allows('shipment.write') && allows('order.read');
  const [filters, setFilters, resetFilters] = useTableFilters<ShipmentListParams>(DEFAULT_FILTERS);
  const sort = parseSortParam(filters.sort);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debouncedOrderCode = useDebounce(filters.orderCode ?? '', 300);
  const queryParams: ShipmentListParams = { ...filters, orderCode: debouncedOrderCode || undefined };

  const { data, isLoading, isError, refetch } = useShipments(queryParams);

  const handleSortChange = (newSort: SortState) => {
    setFilters({ sort: buildSortParam(newSort), page: 0 });
  };

  const handleFiltersApply = (updates: Partial<ShipmentListParams>) => {
    setFilters({ ...updates, page: 0 });
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <PageHeader
          title="Vận đơn"
          description="Theo dõi vận chuyển và kết quả từ đơn vị giao hàng."
        />

        <ShipmentTable
          data={data}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onOpenFilters={() => setFiltersOpen(true)}
          onCreateNew={canCreateShipment ? () => navigate(routes.shipments.create) : undefined}
        />
      </div>

      <ShipmentFiltersDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        canReadCarrier={allows('carrier.read')}
        onApply={handleFiltersApply}
        onReset={resetFilters}
      />
    </AdminLayout>
  );
}
