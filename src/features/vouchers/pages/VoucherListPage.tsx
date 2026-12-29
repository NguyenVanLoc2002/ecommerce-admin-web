import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useMarketingPermission } from '@/features/marketing/useMarketingPermission';
import { routes } from '@/constants/routes';
import { SoftDeleteState } from '@/shared/types/api.types';
import { useVouchers } from '../hooks/useVouchers';
import { VoucherTable } from '../components/VoucherTable';
import { VoucherFiltersDrawer } from '../components/VoucherFiltersDrawer';
import { VoucherPanel } from '../components/VoucherPanel';
import { classifyVoucherWriteError } from '../lib/voucherModel';
import type { VoucherListParams } from '../types/voucher.types';

const DEFAULT_FILTERS: VoucherListParams = {
  page: 0, size: 20, sort: 'createdAt,desc', code: undefined, promotionId: undefined,
  active: undefined, dateFrom: undefined, dateTo: undefined, deletedState: SoftDeleteState.ACTIVE,
};
const FILTER_KEYS: Array<keyof VoucherListParams> = ['active'];

export function VoucherListPage() {
  const navigate = useNavigate();
  const permission = useMarketingPermission('voucher');
  const [filters, setFilters, resetFilters] = useTableFilters(DEFAULT_FILTERS, { booleanKeys: FILTER_KEYS });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debouncedCode = useDebounce(filters.code ?? '', 300);
  const query = useVouchers({ ...filters, code: debouncedCode.trim() || undefined });
  const hasAccess = classifyVoucherWriteError(query.error) !== 'forbidden';

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4" data-frame="IND-EX-VOU-001">
        <PageHeader title="Mã giảm giá" actions={
          permission.canWrite && hasAccess ? (
            <Button type="button" onClick={() => navigate(routes.vouchers.create)} leftIcon={<Plus className="size-4" aria-hidden />}>
              Tạo mã giảm giá
            </Button>
          ) : undefined
        } />
        <VoucherPanel title="Danh sách mã giảm giá">
          <VoucherTable data={query.isSuccess ? query.data : undefined} isLoading={query.isPending} isFetching={query.isFetching}
            error={query.error} onRetry={() => void query.refetch()} onReconcile={async () => (await query.refetch()).isSuccess}
            filters={filters} onFiltersChange={setFilters} onOpenFilters={() => setFiltersOpen(true)} onReset={resetFilters}
            canWrite={permission.canWrite && hasAccess} recheckWrite={permission.recheckWrite} />
        </VoucherPanel>
      </div>
      {hasAccess && filtersOpen && <VoucherFiltersDrawer canReadPromotion={permission.hasPermission('promotion.read')} onClose={() => setFiltersOpen(false)} filters={filters} onApply={setFilters} />}
    </AdminLayout>
  );
}
