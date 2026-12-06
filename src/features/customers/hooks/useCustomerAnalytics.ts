import { skipToken, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import type { SegmentRequest } from '../schemas/customerAnalyticsSchema';
import { customerAnalyticsService } from '../services/customerAnalyticsService';
import type { OfferUsageRequest, RepeatPurchaseFilter } from '../types/customerAnalytics.types';

const analyticsKey = [...queryKeys.customers.all, 'analytics'] as const;
const queryOptions = { gcTime: 0, staleTime: 0, refetchOnWindowFocus: true, retry: false } as const;

export function useCustomerSegments(params: SegmentRequest | undefined) {
  return useQuery({
    ...queryOptions,
    queryKey: [...analyticsKey, 'segments', params],
    queryFn: params
      ? ({ signal }) => customerAnalyticsService.getSegments(params, signal)
      : skipToken,
  });
}

export function useRepeatPurchases(params: RepeatPurchaseFilter | undefined) {
  return useQuery({
    ...queryOptions,
    queryKey: [...analyticsKey, 'repeat-purchases', params],
    queryFn: params
      ? ({ signal }) => customerAnalyticsService.getRepeatPurchases(params, signal)
      : skipToken,
  });
}

export function useOfferUsage(params: OfferUsageRequest | undefined) {
  return useQuery({
    ...queryOptions,
    queryKey: [...analyticsKey, 'offer-usage', params],
    queryFn: params
      ? ({ signal }) => customerAnalyticsService.getOfferUsage(params, signal)
      : skipToken,
  });
}
