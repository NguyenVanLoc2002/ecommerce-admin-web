import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { routes } from '@/constants/routes';
import { queryKeys } from '@/constants/queryKeys';
import { useListWriteFeedback } from '@/shared/hooks/useListWriteFeedback';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { AppError, SoftDeleteState } from '@/shared/types/api.types';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { useCustomers } from '../hooks/useCustomers';
import { CustomerFiltersDrawer } from '../components/CustomerFiltersDrawer';
import { CustomerReadGate, type CustomerAccess } from '../components/CustomerReadGate';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { CustomerTable } from '../components/CustomerTable';
import type { AdminCustomer, AdminCustomerFilter } from '../types/customer.types';

const DEFAULT_FILTERS: AdminCustomerFilter = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  keyword: undefined,
  email: undefined,
  phoneNumber: undefined,
  status: undefined,
  gender: undefined,
  minLoyaltyPoints: undefined,
  maxLoyaltyPoints: undefined,
  dateFrom: undefined,
  dateTo: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

export function CustomerListPage() {
  return <AdminLayout>
    <div className="min-w-0 space-y-4 p-4 sm:p-6">
      <CustomerReadGate>{(access) => <CustomerListContent {...access} />}</CustomerReadGate>
    </div>
  </AdminLayout>;
}

function CustomerListContent({ canWrite, recheckWrite }: CustomerAccess) {
  const [filters, setFilters, resetFilters] = useTableFilters<AdminCustomerFilter>(
    DEFAULT_FILTERS,
    { numberKeys: ['minLoyaltyPoints', 'maxLoyaltyPoints'] },
  );
  const sort = parseSortParam(filters.sort);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomer | undefined>();
  const [formOpen, setFormOpen] = useState(false);

  const debouncedKeyword = useDebounce(filters.keyword ?? '', 300);
  const queryParams: AdminCustomerFilter = {
    ...filters,
    keyword: debouncedKeyword || undefined,
  };

  const { data, isLoading, isError, error, isFetching, refetch } = useCustomers(queryParams);
  const { listHeading, onSaved, onListRefreshed } = useListWriteFeedback({
    resource: 'Khách hàng',
    queryKey: queryKeys.customers.list(queryParams),
    displayedPage: data,
    isError,
    page: filters.page,
    status: filters.status,
    setPage: (page) => setFilters({ page }),
  });

  const handleSortChange = (nextSort: SortState) => {
    setFilters({ sort: buildSortParam(nextSort), page: 0 });
  };

  const openEditForm = (customer: AdminCustomer) => {
    setEditingCustomer(customer);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingCustomer(undefined);
  };

  const handleFiltersApply = (updates: Partial<AdminCustomerFilter>) => {
    setFilters({ ...updates, page: 0 });
  };

  return (
    <>
        <div ref={listHeading} tabIndex={-1} aria-label="Danh sách khách hàng">
          <PageHeader
            title="Khách hàng"
            description="Tra cứu hồ sơ, điểm khả dụng và tình trạng tài khoản."
            actions={
              <Link
                to={routes.customers.segments}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-primary-50 focus-visible:outline-primary-600"
              >
                Phân khúc <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            }
          />
        </div>

        <CustomerTable
          canWrite={canWrite}
          recheckWrite={recheckWrite}
          data={data}
          isLoading={isLoading}
          isError={isError}
          forbidden={error instanceof AppError && error.code === 'FORBIDDEN'}
          isSearching={isFetching && !isLoading}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onOpenFilters={() => setFiltersOpen(true)}
          onResetFilters={resetFilters}
          onEdit={openEditForm}
          onStatusSaved={onSaved}
          onStatusConflict={onListRefreshed}
        />

      <CustomerFiltersDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onApply={handleFiltersApply}
        onReset={resetFilters}
      />

      {canWrite && <CustomerFormModal open={formOpen} onClose={closeForm} customer={editingCustomer} recheckWrite={recheckWrite} />}
    </>
  );
}
