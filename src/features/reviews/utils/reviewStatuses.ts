import type { ReviewStatus } from '@/shared/types/enums';

export const reviewStatusMap = {
  PENDING: { label: 'Chờ duyệt', variant: 'warning' },
  APPROVED: { label: 'Đã duyệt', variant: 'success' },
  REJECTED: { label: 'Đã từ chối', variant: 'danger' },
} as const satisfies Record<ReviewStatus, { label: string; variant: string }>;

export const reviewStatusOptions = Object.entries(reviewStatusMap).map(([value, entry]) => ({
  value,
  label: entry.label,
}));
