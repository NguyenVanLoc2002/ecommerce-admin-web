import { apiClient } from '@/shared/lib/axios';
import { cleanParams } from '@/shared/utils/cleanParams';
import type { SegmentRequest } from '../schemas/customerAnalyticsSchema';
import type {
  CustomerSegmentPage,
  OfferUsageReport,
  OfferUsageRequest,
  RepeatPurchaseFilter,
  RepeatPurchaseReport,
} from '../types/customerAnalytics.types';

const ANALYTICS = '/admin/customers/analytics';

export const customerAnalyticsService = {
  getSegments: (params: SegmentRequest, signal: AbortSignal) =>
    apiClient.get<CustomerSegmentPage>(ANALYTICS + '/segments', {
      params: cleanParams(params),
      signal,
    }),

  getRepeatPurchases: (params: RepeatPurchaseFilter, signal: AbortSignal) =>
    apiClient.get<RepeatPurchaseReport>(ANALYTICS + '/repeat-purchases', { params, signal }),

  getOfferUsage: ({ programId, cohort }: OfferUsageRequest, signal: AbortSignal) =>
    apiClient.get<OfferUsageReport>(ANALYTICS + '/offer-usage', {
      params: { programId, ...cohort },
      signal,
    }),
};
