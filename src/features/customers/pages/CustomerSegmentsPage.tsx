import { useState, type ReactNode } from 'react';
import { isAxiosError } from 'axios';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { CustomerReadGate } from '../components/CustomerReadGate';
import { routes } from '@/constants/routes';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { AdminLayout, PageHeader } from '@/shared/components/layout';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { AppError } from '@/shared/types/api.types';
import {
  CustomerSegmentFilters,
  OfferUsageFilter,
  RepeatPurchaseFilters,
} from '../components/CustomerAnalyticsFilters';
import { OfferUsageResults, RepeatPurchaseResults } from '../components/CustomerAnalyticsReports';
import { CustomerSegmentResults } from '../components/CustomerSegmentResults';
import {
  useCustomerSegments,
  useOfferUsage,
  useRepeatPurchases,
} from '../hooks/useCustomerAnalytics';
import {
  cohortFilterSchema,
  cohortRequest,
  defaultCohortFilters,
  defaultSegmentFilters,
  offerFilterSchema,
  segmentFilterSchema,
  type OfferFilters,
} from '../schemas/customerAnalyticsSchema';

const segmentDefaults = { ...defaultSegmentFilters, page: 0, size: 20 };
const offerDefaults: OfferFilters = { programId: '', scope: 'PROGRAM' };
const reportOptions = { namespace: 'cohort' };
const pageSizes = [10, 20, 50, 100];

function isForbidden(error: unknown) {
  return (
    (error instanceof AppError && error.code === 'FORBIDDEN') ||
    (isAxiosError(error) && error.response?.status === 403)
  );
}

function AnalyticsResult<T>({
  query,
  label,
  children,
}: {
  query: UseQueryResult<T>;
  label: string;
  children: (data: T) => ReactNode;
}) {
  if (query.isError) {
    return (
      <div role="alert">
        <ErrorCard message={`Không tải được ${label}.`} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  if (!query.data) {
    return (
      <p role="status" className="py-4 text-sm text-gray-600">
        Đang tải {label}…
      </p>
    );
  }

  return children(query.data);
}

export function CustomerSegmentsPage() {
  return <AdminLayout>
    <div className="min-w-0 space-y-4 p-4 sm:p-6">
      <CustomerReadGate>{() => <CustomerSegmentsContent />}</CustomerReadGate>
    </div>
  </AdminLayout>;
}

function CustomerSegmentsContent() {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reportDefaults] = useState(defaultCohortFilters);
  const [{ page, size, ...segmentFilters }, setSegmentFilters, resetSegmentFilters] =
    useTableFilters(segmentDefaults);
  const [cohortFilters, setCohortFilters] = useTableFilters(reportDefaults, reportOptions);
  const [offerFilters, setOfferFilters] = useTableFilters(offerDefaults);
  const segment = segmentFilterSchema.safeParse(segmentFilters);
  const cohort = cohortFilterSchema.safeParse(cohortFilters);
  const offer = offerFilterSchema.safeParse(offerFilters);
  const programId = offer.success ? offer.data.programId : undefined;
  const reportingPeriod = cohort.success ? cohortRequest(cohort.data) : undefined;
  const offerUsesPeriod = offer.success && offer.data.scope === 'COHORT';
  const offerRequest =
    programId && (!offerUsesPeriod || reportingPeriod)
      ? { programId, cohort: offerUsesPeriod ? reportingPeriod : undefined }
      : undefined;

  const segments = useCustomerSegments(
    segment.success
      ? {
          ...segment.data,
          page: Number.isInteger(page) && page >= 0 && page <= 2147483647 ? page : 0,
          size: pageSizes.includes(size) ? size : segmentDefaults.size,
        }
      : undefined,
  );
  const repeatPurchases = useRepeatPurchases(reportingPeriod);
  const offerUsage = useOfferUsage(offerRequest);
  const forbidden = [segments.error, repeatPurchases.error, offerUsage.error].some(isForbidden);

  return (
    <>
        <PageHeader
          title="Phân khúc khách hàng"
          description="Theo dõi lần mua gần nhất, nhóm khách và tình trạng đối soát."
          actions={
            <Link
              to={routes.customers.list}
              className="inline-flex items-center rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-primary-50 focus-visible:outline-primary-600"
            >
              Danh sách khách hàng
            </Link>
          }
        />
        {forbidden ? (
          <div role="alert">
            <ErrorCard message="Bạn không có quyền xem phân tích khách hàng." />
          </div>
        ) : (
          <>
            <section
              aria-labelledby="groups-heading"
              className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="groups-heading" className="font-bold text-ink">Khách hàng theo phân khúc</h2>
                <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)} leftIcon={<SlidersHorizontal className="size-4" aria-hidden />}>
                  Bộ lọc
                </Button>
              </div>
              <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Lọc khách hàng theo phân khúc">
                {filtersOpen && <CustomerSegmentFilters
                  key={JSON.stringify(segmentFilters)}
                  filters={segmentFilters}
                  onApply={(filters) => { setSegmentFilters({ ...filters, page: 0 }); setFiltersOpen(false); }}
                  onReset={() => { resetSegmentFilters(); setFiltersOpen(false); }}
                />}
              </Drawer>
              {segment.success ? (
                <AnalyticsResult query={segments} label="nhóm khách hàng">
                  {(data) => (
                    <CustomerSegmentResults
                      data={data}
                      setPage={(page) => setSegmentFilters({ page })}
                      setPageSize={(size) => setSegmentFilters({ size, page: 0 })}
                    />
                  )}
                </AnalyticsResult>
              ) : (
                <p role="alert">Kiểm tra lại bộ lọc hoặc đặt lại để tải danh sách khách.</p>
              )}
            </section>

            <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section
              aria-labelledby="cohort-heading"
              className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4"
            >
              <h2 id="cohort-heading" className="font-semibold text-gray-900">
                Tỷ lệ mua lại
              </h2>
              <RepeatPurchaseFilters
                key={JSON.stringify(cohortFilters)}
                filters={cohortFilters}
                onApply={setCohortFilters}
              />
              {cohort.success ? (
                <AnalyticsResult query={repeatPurchases} label="báo cáo mua lại">
                  {(report) => <RepeatPurchaseResults report={report} />}
                </AnalyticsResult>
              ) : (
                <p role="alert">Kiểm tra lại kỳ báo cáo để tải nhóm mua lần đầu.</p>
              )}
            </section>

            <section
              aria-labelledby="offer-heading"
              className="min-w-0 space-y-3 rounded-xl border border-line bg-white p-4"
            >
              <h2 id="offer-heading" className="font-semibold text-gray-900">
                Sử dụng ưu đãi
              </h2>
              <OfferUsageFilter
                key={JSON.stringify(offerFilters)}
                filters={offerFilters}
                onApply={setOfferFilters}
              />
              {offerRequest ? (
                <>
                  {offerRequest.cohort && (
                    <p className="text-sm text-gray-600">
                      Lượt nhận được lọc theo kỳ báo cáo đã chọn.
                    </p>
                  )}
                  <AnalyticsResult query={offerUsage} label="báo cáo sử dụng ưu đãi">
                    {(report) => <OfferUsageResults report={report} />}
                  </AnalyticsResult>
                </>
              ) : programId ? (
                <p role="alert">Kiểm tra lại kỳ báo cáo để đối chiếu nhóm nhận ưu đãi.</p>
              ) : (
                <p role={offer.success ? undefined : 'alert'} className="text-sm text-gray-600">
                  {offer.success
                    ? 'Nhập mã chương trình để kiểm tra dữ liệu.'
                    : 'Kiểm tra lại mã chương trình hoặc phạm vi lượt nhận.'}
                </p>
              )}
            </section>
            </div>
          </>
        )}
    </>
  );
}
