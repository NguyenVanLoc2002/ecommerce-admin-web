import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { AppError } from '@/shared/types/api.types';
import { Button } from '@/shared/components/ui/Button';
import { paymentService } from '../services/paymentService';

const refundLabels: Record<string, string> = {
  PENDING: 'Chờ xử lý', PROCESSING: 'Đang xử lý', COMPLETED: 'Đã xác nhận hoàn',
  FAILED: 'Thất bại', CANCELLED: 'Đã hủy',
};
const webhookLabels: Record<string, string> = {
  RECEIVED: 'Đã tiếp nhận', PROCESSED: 'Đã xử lý', IGNORED: 'Đã bỏ qua', FAILED: 'Xử lý thất bại',
};
const label = (labels: Record<string, string>, status: string) =>
  Object.prototype.hasOwnProperty.call(labels, status) ? labels[status] : 'Không xác định';

function QueryFailure({ error, retry }: { error: unknown; retry: () => void }) {
  const forbidden = error instanceof AppError && error.code === 'FORBIDDEN';
  return (
    <div role="alert" className="space-y-2 text-sm text-danger-700">
      <p>{forbidden ? 'Bạn không có quyền xem dữ liệu này.' : 'Không tải được lịch sử vận hành.'}</p>
      {!forbidden && <Button type="button" size="sm" variant="secondary" onClick={retry}>Thử lại</Button>}
    </div>
  );
}

export function PaymentAuditPanel({ paymentId, actorKey }: { paymentId: string; actorKey: string }) {
  const id = useId();
  const [showRefunds, setShowRefunds] = useState(false);
  const [showWebhooks, setShowWebhooks] = useState(false);
  const refunds = useQuery({
    queryKey: [...queryKeys.payments.detail(paymentId), 'refund-audit', actorKey],
    queryFn: ({ signal }) => paymentService.getRefundAudit(paymentId, signal),
    enabled: showRefunds, retry: false, staleTime: 0, gcTime: 0,
  });
  const webhooks = useQuery({
    queryKey: [...queryKeys.payments.detail(paymentId), 'webhook-audit', actorKey],
    queryFn: ({ signal }) => paymentService.getWebhookAudit(paymentId, signal),
    enabled: showWebhooks, retry: false, staleTime: 0, gcTime: 0,
  });

  return (
    <section className="min-w-0 space-y-3 rounded-lg border border-line bg-surface p-4" aria-labelledby={`${id}-title`} data-frame="REF-100">
      <h2 id={`${id}-title`} className="font-semibold text-gray-900">Tra cứu hoàn tiền và thông báo từ đối tác</h2>
      <p className="text-sm text-gray-600">Chỉ xem dữ liệu. Đã xử lý thông báo và đã hoàn tiền là hai trạng thái riêng.</p>
      <Button type="button" size="sm" variant="secondary" aria-controls={`${id}-refunds`} aria-expanded={showRefunds} onClick={() => setShowRefunds((open) => !open)}>Lịch sử hoàn tiền</Button>
      <div id={`${id}-refunds`} hidden={!showRefunds}>
        {showRefunds && (refunds.isError ? <QueryFailure error={refunds.error} retry={() => void refunds.refetch()} />
          : refunds.isFetching ? <p role="status" className="text-sm">Đang tải hoàn tiền…</p>
            : !refunds.data?.length ? <p className="text-sm text-gray-600">Chưa có khoản hoàn tiền.</p>
              : <ul className="max-h-64 space-y-2 overflow-y-auto" tabIndex={0} aria-label="Các khoản hoàn tiền">
                {refunds.data.map((item) => <li key={item.id} className="break-words rounded border border-line p-2 text-sm">
                  <p className="break-all font-medium">{item.refundCode || 'Khoản hoàn'} · {formatMoney(item.amount)}</p>
                  <p>{label(refundLabels, item.status)}</p>
                  <p className="text-gray-600">Yêu cầu: {formatDateTime(item.createdAt)}</p>
                  {item.status === 'COMPLETED' && item.refundedAt && <p className="text-gray-600">Xác nhận: {formatDateTime(item.refundedAt)}</p>}
                </li>)}
              </ul>)}
      </div>
      <Button type="button" size="sm" variant="secondary" aria-controls={`${id}-webhooks`} aria-expanded={showWebhooks} onClick={() => setShowWebhooks((open) => !open)}>Lịch sử thông báo tự động</Button>
      <div id={`${id}-webhooks`} hidden={!showWebhooks}>
        {showWebhooks && (webhooks.isError ? <QueryFailure error={webhooks.error} retry={() => void webhooks.refetch()} />
          : webhooks.isFetching ? <p role="status" className="text-sm">Đang tải thông báo từ đối tác…</p>
            : !webhooks.data?.length ? <p className="text-sm text-gray-600">Chưa nhận được thông báo từ đối tác cho khoản thanh toán này.</p>
              : <ul className="max-h-64 space-y-2 overflow-y-auto" tabIndex={0} aria-label="Thông báo từ đối tác">
                {webhooks.data.map((item) => <li key={item.id} className="break-words rounded border border-line p-2 text-sm">
                  <p className="font-medium">{item.provider || 'Nhà cung cấp không xác định'} · {label(webhookLabels, item.status)}</p>
                  <p>{item.signatureValid === true ? 'Chữ ký hợp lệ' : item.signatureValid === false ? 'Chữ ký không hợp lệ' : 'Chưa xác minh chữ ký'}</p>
                  <p className="text-gray-600">Tiếp nhận: {formatDateTime(item.createdAt)}</p>
                  {item.processedAt && <p className="text-gray-600">Xử lý: {formatDateTime(item.processedAt)}</p>}
                </li>)}
              </ul>)}
      </div>
    </section>
  );
}
