import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormField } from '@/shared/components/form';
import { Button, Checkbox, Modal } from '@/shared/components/ui';
import { toast } from '@/shared/stores/uiStore';
import { formatDateTime } from '@/shared/utils/formatDate';
import { useLoyaltyMutation } from '../hooks/useLoyalty';
import { actionSchema } from '../lib/loyaltyForms';
import { allowsRestock, backendCode, forbidden, fromVietnamInput, loyaltyErrorText, requiresReceipt } from '../lib/loyaltyModel';
import { loyaltyService } from '../services/loyaltyService';
import { actionLabels, type ActionInput, type Redemption, type RedemptionAction } from '../types/loyalty.types';

type Values = z.infer<typeof actionSchema>;

export function RedemptionActionModal({ redemption, action, close, refresh }: {
  redemption: Redemption; action: RedemptionAction; close: () => void; refresh: () => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(actionSchema),
    defaultValues: { reason: '', documentRef: '', receivedAt: '', restockConfirmed: false },
  });
  const [review, setReview] = useState<ActionInput>();
  const write = useLoyaltyMutation<ActionInput, Redemption>(
    `redemption:${redemption.redemptionId}:action`, (body, key) => loyaltyService.act(redemption.redemptionId, body, key),
  );
  const blocked = forbidden(write.error) || backendCode(write.error) === 'LOYALTY_INVALID_TRANSITION';
  const title = actionLabels[action];
  const onReview = form.handleSubmit((values) => {
    const hasReceipt = requiresReceipt(action);
    const receivedAt = hasReceipt ? fromVietnamInput(values.receivedAt) : undefined;
    if (hasReceipt) {
      const actual = Date.parse(receivedAt ?? '');
      const earliest = Math.max(Date.parse(redemption.acceptedAt), redemption.receivedAt ? Date.parse(redemption.receivedAt) : 0);
      if (!Number.isFinite(actual) || actual < earliest || actual > Date.now()) {
        form.setError('receivedAt', { message: 'Thời điểm nhận phải trong khoảng sau tiếp nhận/lần nhận trước và không vượt quá hiện tại.' });
        return;
      }
    }
    setReview({
      action, reason: values.reason, documentRef: values.documentRef, receivedAt,
      restockConfirmed: allowsRestock(action) && values.restockConfirmed,
    });
  });
  const submit = async () => {
    if (!review || blocked || write.isPending) return;
    try {
      await write.mutateAsync(review);
      toast.success('Máy chủ đã xác nhận cập nhật lượt đổi.');
      close();
    } catch { /* keep the exact reviewed input for retry */ }
  };
  return <Modal open onClose={close} closeDisabled={write.isPending} title={title}
    description={review ? 'Đối chiếu trước khi gửi yêu cầu.' : 'Máy chủ kiểm tra trạng thái, quyền và chứng từ khi xử lý.'}
    footer={<>
      <Button variant="secondary" disabled={write.isPending} onClick={close}>Đóng</Button>
      {!review && <Button type="submit" form="loyalty-action-form">Xem lại</Button>}
      {review && !write.isError && <Button variant="secondary" disabled={write.isPending} onClick={() => setReview(undefined)}>Chỉnh lại</Button>}
      {review && blocked && <Button onClick={() => { refresh(); close(); }}>Tải lại lượt đổi</Button>}
      {review && !blocked && <Button disabled={write.isPending} onClick={() => void submit()}>
        {write.isPending ? 'Đang gửi…' : write.isError ? 'Kiểm tra lại đúng yêu cầu' : 'Xác nhận'}
      </Button>}
    </>}>
    {review ? <dl className="space-y-3 break-words text-sm">
      <div><dt className="font-semibold">Lượt đổi</dt><dd>{redemption.redemptionId}</dd></div>
      <div><dt className="font-semibold">Lý do</dt><dd>{review.reason}</dd></div>
      <div><dt className="font-semibold">Chứng từ</dt><dd>{review.documentRef}</dd></div>
      {review.receivedAt && <div><dt className="font-semibold">Thời điểm khách nhận</dt><dd>{formatDateTime(review.receivedAt)}</dd></div>}
      {allowsRestock(action) && <div><dt className="font-semibold">Xác nhận nhập lại</dt><dd>{review.restockConfirmed ? 'Có' : 'Không'}</dd></div>}
    </dl> : <FormProvider {...form}>
      <form id="loyalty-action-form" noValidate onSubmit={(event) => void onReview(event)} className="space-y-4">
        <FormField name="reason" label="Lý do" multiline required />
        <FormField name="documentRef" label="Mã chứng từ" required />
        {requiresReceipt(action) && <FormField name="receivedAt" label="Thời điểm nhận (giờ Việt Nam)" required type="datetime-local" />}
        {allowsRestock(action) && <Controller name="restockConfirmed" control={form.control} render={({ field }) =>
          <Checkbox checked={field.value} onChange={field.onChange} label="Đã kiểm tra và xác nhận nhập lại quà" />
        } />}
      </form>
    </FormProvider>}
    {write.isError && <p className="my-3 text-sm text-danger-700" role="alert">{loyaltyErrorText(write.error)}</p>}
  </Modal>;
}
