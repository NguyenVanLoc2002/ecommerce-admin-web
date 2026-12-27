import { apiClient } from '@/shared/lib/axios';
import { AppError } from '@/shared/types/api.types';
import type { Detail, DetailMethod, FinanceFilter, MetricKey, Summary } from './financeTypes';
export * from './financeTypes';

export function financeError(error: unknown): 'denied' | 'stale' | 'limit' | 'error' {
  if (error instanceof AppError) {
    if (['FORBIDDEN','UNAUTHORIZED','ACCOUNT_DISABLED'].includes(error.code)) return 'denied';
    if (['CONCURRENT_MODIFICATION','CONFLICT','NOT_FOUND'].includes(error.code)) return 'stale';
    if (error.code === 'VALIDATION_ERROR') return 'limit';
  }
  return 'error';
}
export const financeService = {
  summary: (filter: FinanceFilter, signal?: AbortSignal) =>
    apiClient.get<Summary>('/admin/finance/summary', { params: filter, signal }),
  detail: (summary: Summary, metricKey: MetricKey, page: number, day?: string, method?: DetailMethod, signal?: AbortSignal) =>
    apiClient.get<Detail>('/admin/finance/transactions', {
      params: { reportToken: summary.reportToken, metricKey, page, size: 25, day, method }, signal,
    }),
};
