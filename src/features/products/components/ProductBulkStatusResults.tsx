import { Button } from '@/shared/components/ui/Button';
import type { ProductBulkStatusResult } from '../types/product.types';

interface ProductBulkStatusResultsProps {
  result: ProductBulkStatusResult;
  onRetry?: (id: string) => void;
  pending: boolean;
  retryingId?: string;
}

export function ProductBulkStatusResults({
  result,
  onRetry,
  pending,
  retryingId,
}: ProductBulkStatusResultsProps) {
  const failedCount = result.outcomes.filter((outcome) => !outcome.succeeded).length;
  const succeededCount = result.outcomes.length - failedCount;
  const actionLabel = result.status === 'ARCHIVED' ? 'Lưu trữ' : 'Xuất bản';

  return (
    <section aria-label="Kết quả cập nhật sản phẩm" className="rounded-lg border border-gray-200">
      <p role="status" className="px-4 py-3 text-sm font-medium text-gray-900">
        {actionLabel} · {succeededCount} thành công · {failedCount} lỗi
      </p>
      <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto border-t border-gray-200">
        {result.outcomes.map((outcome) => (
          <li
            key={outcome.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 text-sm"
          >
            <div className="min-w-0">
              <code className="break-all text-xs text-gray-600">{outcome.id}</code>
              <p className={outcome.succeeded ? 'text-success-700' : 'text-danger-700'}>
                {outcome.succeeded ? 'Thành công' : outcome.message}
              </p>
            </div>
            {!outcome.succeeded && onRetry && (
              <Button
                variant="secondary"
                size="sm"
                aria-label={'Thử lại ' + outcome.id}
                onClick={() => onRetry(outcome.id)}
                disabled={pending}
                isLoading={retryingId === outcome.id}
              >
                Thử lại
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
