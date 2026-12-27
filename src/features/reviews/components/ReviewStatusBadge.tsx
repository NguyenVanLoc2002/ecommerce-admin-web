import { Badge } from '@/shared/components/ui/Badge';
import type { ReviewStatus } from '@/shared/types/enums';
import { reviewStatusMap } from '../utils/reviewStatuses';

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const entry = reviewStatusMap[status];
  return <Badge variant={entry?.variant} dot>{entry?.label ?? 'Chưa rõ'}</Badge>;
}
