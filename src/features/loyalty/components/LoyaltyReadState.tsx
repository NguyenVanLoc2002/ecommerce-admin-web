import { ErrorCard, ForbiddenState, NotFoundState } from '@/shared/components/feedback';
import { Spinner } from '@/shared/components/ui/Spinner';
import { forbidden, recordMissing } from '../lib/loyaltyModel';

export function LoyaltyReadState({ error, retry }: { error?: unknown; retry?: () => void }) {
  if (forbidden(error)) return <ForbiddenState />;
  if (recordMissing(error)) return <NotFoundState />;
  if (error) return <ErrorCard message="Không tải được dữ liệu tích điểm và đổi quà." onRetry={retry} />;
  return <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted" role="status"><Spinner /> Đang tải…</div>;
}
