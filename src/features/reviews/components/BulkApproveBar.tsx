import { CheckCheck, RotateCw, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import type { ApprovalOutcome, ApprovalResult } from '../hooks/reviewModerationOutcome';

interface BulkProgress { done: number; total: number }

const badges = {
  approved: { label: 'Đã duyệt', variant: 'success' },
  conflict: { label: 'Đã đổi trạng thái', variant: 'warning' },
  forbidden: { label: 'Không có quyền', variant: 'danger' },
  missing: { label: 'Không còn khả dụng', variant: 'default' },
  failed: { label: 'Chưa xác nhận được', variant: 'danger' },
  'not-run': { label: 'Chưa gửi', variant: 'default' },
} as const satisfies Record<ApprovalOutcome, { label: string; variant: string }>;

interface BulkApproveBarProps {
  selectedCount: number;
  progress: BulkProgress | null;
  results: ApprovalResult[];
  canRetry: boolean;
  onApproveAll: () => void;
  onClearSelection: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

export function BulkApproveBar({
  selectedCount, progress, results, canRetry, onApproveAll, onClearSelection, onRetry, onDismiss,
}: BulkApproveBarProps) {
  if (selectedCount === 0 && !progress && results.length === 0) return null;
  const approved = results.filter(({ outcome }) => outcome === 'approved').length;
  const failed = results.filter(({ outcome }) => outcome === 'failed').length;

  return (
    <div className="space-y-3 border-y border-primary-100 bg-primary-50/40 px-4 py-3">
      {progress ? (
        <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium tabular-nums">Đã xử lý {progress.done}/{progress.total} đánh giá</span>
          <progress className="h-2 w-32 accent-primary-600" value={progress.done} max={progress.total} aria-label="Tiến độ duyệt hàng loạt" />
        </div>
      ) : (
        <>
          {selectedCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Đã chọn {selectedCount} đánh giá</span>
              <Button size="sm" onClick={onApproveAll} leftIcon={<CheckCheck className="size-4" />}>Duyệt tất cả</Button>
              <Button variant="ghost" size="sm" onClick={onClearSelection}>Bỏ chọn</Button>
            </div>
          )}
          {results.length > 0 && (
            <div className="min-w-0 rounded-md border border-line bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="text-sm font-semibold">Đã duyệt {approved}/{results.length} đánh giá</p>
                <div className="flex flex-wrap items-center gap-1">
                  {canRetry && failed > 0 && (
                    <Button size="sm" variant="secondary" onClick={onRetry} leftIcon={<RotateCw className="size-4" />}>
                      Thử lại {failed} mục lỗi
                    </Button>
                  )}
                  <Button variant="ghost" size="icon-sm" onClick={onDismiss} aria-label="Đóng kết quả duyệt">
                    <X className="size-4" aria-hidden />
                  </Button>
                </div>
              </div>
              <ul className="mt-2 max-h-48 divide-y divide-gray-100 overflow-y-auto text-sm" tabIndex={0} aria-label="Kết quả từng đánh giá">
                {results.map(({ id, customerName, productName, outcome }) => (
                  <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{customerName} · {productName}</span>
                    <Badge variant={badges[outcome].variant}>{badges[outcome].label}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
