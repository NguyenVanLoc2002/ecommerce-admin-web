import { useState, type ReactNode } from 'react';
import { isAxiosError } from 'axios';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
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
        <ErrorCard message={`Could not load ${label}.`} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  if (!query.data) {
    return (
      <p role="status" className="py-4 text-sm text-gray-600">
        Loading {label}…
      </p>
    );
  }

  return children(query.data);
}

export function CustomerSegmentsPage() {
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
    <AdminLayout>
      <div className="space-y-6 p-4 sm:p-6">
        <PageHeader
          title="Customer segmentation"
          actions={
            <Link
              to={routes.customers.list}
              className="text-sm font-medium text-primary-700 hover:underline"
            >
              Back to customers
            </Link>
          }
        />
        {forbidden ? (
          <div role="alert">
            <ErrorCard message="You do not have permission to view customer analytics." />
          </div>
        ) : (
          <>
            <section
              aria-labelledby="groups-heading"
              className="space-y-4 rounded-lg border border-gray-200 bg-white p-4"
            >
              <h2 id="groups-heading" className="font-semibold text-gray-900">
                Purchase groups
              </h2>
              <CustomerSegmentFilters
                key={JSON.stringify(segmentFilters)}
                filters={segmentFilters}
                onApply={(filters) => setSegmentFilters({ ...filters, page: 0 })}
                onReset={resetSegmentFilters}
              />
              {segment.success ? (
                <AnalyticsResult query={segments} label="customer groups">
                  {(data) => (
                    <CustomerSegmentResults
                      data={data}
                      setPage={(page) => setSegmentFilters({ page })}
                      setPageSize={(size) => setSegmentFilters({ size, page: 0 })}
                    />
                  )}
                </AnalyticsResult>
              ) : (
                <p role="alert">Correct the segment filters or clear them to load customers.</p>
              )}
            </section>

            <section
              aria-labelledby="cohort-heading"
              className="space-y-4 rounded-lg border border-gray-200 bg-white p-4"
            >
              <h2 id="cohort-heading" className="font-semibold text-gray-900">
                Repeat purchases by cohort
              </h2>
              <RepeatPurchaseFilters
                key={JSON.stringify(cohortFilters)}
                filters={cohortFilters}
                onApply={setCohortFilters}
              />
              {cohort.success ? (
                <AnalyticsResult query={repeatPurchases} label="repeat purchases">
                  {(report) => <RepeatPurchaseResults report={report} />}
                </AnalyticsResult>
              ) : (
                <p role="alert">Correct the reporting period to load cohorts.</p>
              )}
            </section>

            <section
              aria-labelledby="offer-heading"
              className="space-y-4 rounded-lg border border-gray-200 bg-white p-4"
            >
              <h2 id="offer-heading" className="font-semibold text-gray-900">
                Offer usage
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
                      Receipts are filtered by the reporting period above.
                    </p>
                  )}
                  <AnalyticsResult query={offerUsage} label="offer usage">
                    {(report) => <OfferUsageResults report={report} />}
                  </AnalyticsResult>
                </>
              ) : programId ? (
                <p role="alert">Correct the reporting period to load offer receipt cohorts.</p>
              ) : (
                <p role={offer.success ? undefined : 'alert'} className="text-sm text-gray-600">
                  {offer.success
                    ? 'Enter a program ID to check data availability.'
                    : 'Correct the offer program ID or receipt scope.'}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
