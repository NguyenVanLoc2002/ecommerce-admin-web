import { useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { queryKeys } from '@/constants/queryKeys';
import { toast } from '@/shared/stores/uiStore';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { SoftDeleteState, type PaginatedResponse } from '@/shared/types/api.types';
import { buildSortParam, parseSortParam } from '@/shared/utils/sort';
import type { SortState } from '@/shared/components/table/types';
import { useCustomers } from '../hooks/useCustomers';
import { CustomerFiltersDrawer } from '../components/CustomerFiltersDrawer';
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
  const queryClient = useQueryClient();
  const { key: locationKey } = useLocation();
  const currentLocation = useRef(locationKey);
  const listHeading = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    currentLocation.current = locationKey;
  }, [locationKey]);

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

  const { data, isLoading, isError, isFetching, refetch } = useCustomers(queryParams);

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

  const recoverListFocus = () => {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) listHeading.current?.focus();
    });
  };

  const handleStatusSaved = (customer: AdminCustomer) => {
    const saved = `Customer status: ${formatEnumLabel(customer.status)}.`;
    if (currentLocation.current !== locationKey || !listHeading.current) {
      toast.success(saved);
      return;
    }

    const refreshed = queryClient.getQueryState<PaginatedResponse<AdminCustomer>>(
      queryKeys.customers.list(queryParams),
    );
    if (refreshed?.status === 'error') {
      toast.info(`${saved} The list could not be refreshed. Use Retry to load the latest data.`);
      recoverListFocus();
      return;
    }

    const leftFilter = filters.status && customer.status !== filters.status;
    toast.success(
      leftFilter ? `${saved} The customer no longer matches the current filter.` : saved,
    );

    const page = refreshed?.data;
    if (!page) return;
    const rowStillVisible = page.items.some(({ id }) => id === customer.id);
    if (!rowStillVisible) recoverListFocus();

    const lastPage = Math.max(0, page.totalPages - 1);
    if (page.items.length === 0 && (filters.page ?? 0) > lastPage) {
      setFilters({ page: lastPage });
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <div ref={listHeading} tabIndex={-1} aria-label="Customers list">
          <PageHeader
            title="Customers"
            description="Manage customer accounts, profiles, status, and loyalty data."
          />
        </div>

        <CustomerTable
          data={data}
          isLoading={isLoading}
          isError={isError}
          isSearching={isFetching && !isLoading}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={handleSortChange}
          onOpenFilters={() => setFiltersOpen(true)}
          onEdit={openEditForm}
          onStatusSaved={handleStatusSaved}
        />
      </div>

      <CustomerFiltersDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onApply={handleFiltersApply}
        onReset={resetFilters}
      />

      <CustomerFormModal open={formOpen} onClose={closeForm} customer={editingCustomer} />
    </AdminLayout>
  );
}
