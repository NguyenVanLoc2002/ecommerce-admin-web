import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useRef, type FormEvent } from 'react';
import { queryKeys } from '@/constants/queryKeys';
import { routes } from '@/constants/routes';
import { Button } from '@/shared/components/ui/Button';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { returnError } from './returnDisplay';
import { formatMoney } from '@/shared/utils/formatMoney';
import { settleReturnRefund, type OrderReturn, type ReturnDetail, type ReturnRefund, type RefundSettlement } from '../services/orderReturnService';

const refundStatus: Record<string, string> = {
  PENDING: 'Chờ xử lý', PROCESSING: 'Đang xử lý', COMPLETED: 'Đã hoàn tiền',
  FAILED: 'Thất bại', CANCELLED: 'Đã hủy',
};

export function ReturnRefundSettlement({ entry, refund, canWrite, canReadPayment, onForbidden }: {
  entry: OrderReturn; refund: ReturnRefund; canWrite: boolean; canReadPayment: boolean; onForbidden?: () => void;
}) {
  const queryClient = useQueryClient();
  const { confirm } = useConfirmDialog();
  const email = useAuthStore((state) => state.user?.email);
  const inFlight = useRef(false);
  const mutation = useMutation({
    mutationFn: (operation: RefundSettlement) => settleReturnRefund(entry, operation),
    onError: (error) => { if (error instanceof AppError && error.code === 'FORBIDDEN') onForbidden?.(); },
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.orders.returnDetail(entry.id),
        (previous: ReturnDetail | undefined) =>
          previous ? { ...previous, refund: result } : previous);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.returnDetail(entry.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(entry.orderId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.invoices.all }),
      ]);
    },
  });

  const isCod = refund.paymentMethod === 'COD';
  const isMaker = Boolean(email && refund.settlementSubmittedBy &&
    email.toLowerCase() === refund.settlementSubmittedBy.toLowerCase());
  const canSubmitEvidence = canWrite && refund.status === 'PENDING' && (isCod || refund.paymentMethod === 'ONLINE');
  const canReviewCod = canWrite && isCod && refund.status === 'PROCESSING' && Boolean(refund.settlementSubmittedBy);
  const pending = mutation.isPending;

  async function submitEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reference = String(new FormData(event.currentTarget).get('reference') ?? '').trim();
    if (!canSubmitEvidence || pending || inFlight.current || !reference) return;
    inFlight.current = true;
    try {
      if (isCod && !await confirm({ title: 'Gửi bằng chứng chuyển khoản COD?', description: reference,
        confirmLabel: 'Gửi bằng chứng' })) return;
      await mutation.mutateAsync({ action: isCod ? 'cod/evidence' : 'paypal/verify', reference }).catch(() => undefined);
    } finally { inFlight.current = false; }
  }

  async function confirmCod() {
    if (pending || isMaker || !canReviewCod || inFlight.current) return;
    inFlight.current = true;
    try {
      const accepted = await confirm({
        title: 'Xác nhận đã chuyển khoản hoàn COD?',
        description: `Đối chiếu bằng chứng chuyển ${formatMoney(refund.amount)} trước khi xác nhận.`,
        confirmLabel: 'Xác nhận hoàn tiền',
      });
      if (accepted) await mutation.mutateAsync({ action: 'cod/confirm' }).catch(() => undefined);
    } finally { inFlight.current = false; }

  }

  return (
    <section aria-label="Khoản hoàn đổi trả" className="space-y-2 border-t border-gray-200 pt-3">
      <h4 className="font-medium">Khoản hoàn đổi trả</h4>
      <p>{refund.refundCode} · {formatMoney(refund.amount)} · {refundStatus[refund.status] ?? 'Chưa xác định trạng thái'}</p>
      {refund.refundedAt && refund.status === 'COMPLETED' && <p>Đã hoàn lúc {formatDateTime(refund.refundedAt)}</p>}
      {canReadPayment && <Link className="text-primary-700 underline" to={routes.payments.detail(refund.paymentId)}>Chi tiết thanh toán</Link>}
      {canSubmitEvidence && (
        <form key={refund.status} className="space-y-2" onSubmit={(event) => void submitEvidence(event)}>
          <label className="block">
            {isCod ? 'Tham chiếu chuyển khoản COD' : 'ID hoàn tiền PayPal'}
            <input className="block w-full rounded border px-2 py-1" name="reference" maxLength={isCod ? 180 : 100}
              pattern={isCod ? '.*\\S.*' : '[A-Za-z0-9\\-]+'} required disabled={pending} />
          </label>
          {!isCod && <p className="text-sm text-gray-600">Dùng mã hoàn {refund.refundCode} làm mã hóa đơn khi hoàn qua PayPal.</p>}
          <Button type="submit" isLoading={pending}>{isCod ? 'Gửi bằng chứng chuyển khoản' : 'Tra cứu kết quả hoàn PayPal'}</Button>
        </form>
      )}
      {canReviewCod && (
        <>
          <p>Chuyển khoản {refund.settlementReference?.replace(/^COD:/, '')} · Người gửi {refund.settlementSubmittedBy}</p>
          {isMaker
            ? <p>Một quản trị viên khác phải xác nhận chuyển khoản.</p>
            : <Button isLoading={pending} onClick={() => void confirmCod()}>Xem lại và xác nhận chuyển khoản</Button>}
        </>
      )}
      {mutation.isError && <p role="alert">{returnError(mutation.error)}</p>}
      {mutation.isSuccess && mutation.data.status === 'PENDING' && (
        <p role="status">PayPal chưa trả kết quả hoàn tất. Hãy kiểm tra lại khi trạng thái thay đổi.</p>
      )}
      {mutation.isSuccess && mutation.data.status === 'PROCESSING' && (
        <p role="status">Đã ghi nhận bằng chứng. Một quản trị viên khác phải xác nhận chuyển khoản.</p>
      )}
      {mutation.isSuccess && mutation.data.status === 'COMPLETED' && <p role="status">Đã xác nhận hoàn tiền.</p>}
    </section>
  );
}
