import { useEffect, useId } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FormField } from '@/shared/components/form/FormField';

const orderNoteSchema = z.object({
  note: z.string().trim().min(1, 'Nhập nội dung trước khi xác nhận.').max(500, 'Tối đa 500 ký tự.'),
});
type Mode = 'request' | 'reconcile-confirmed' | 'reconcile-active';

const CONFIG = {
  request: {
    title: 'Yêu cầu hủy đơn',
    description: 'hệ thống kiểm tra điều kiện hủy. Nếu hãng vận chuyển chưa trả kết quả, đơn vẫn hoạt động cho đến khi đối soát. Đơn đã thu tiền không tự động hoàn tiền.',
    label: 'Lý do hủy',
    confirm: 'Gửi yêu cầu hủy',
    cancel: 'Giữ đơn hàng',
  },
  'reconcile-confirmed': {
    title: 'Ghi nhận hãng đã hủy vận đơn?',
    description: 'Chỉ chọn khi đã xác minh với hãng vận chuyển. Hệ thống ghi nhận kết quả; không gửi lại yêu cầu hủy.',
    label: 'Ghi chú đối soát',
    confirm: 'Xác nhận đã hủy',
    cancel: 'Quay lại',
  },
  'reconcile-active': {
    title: 'Ghi nhận vận đơn vẫn hoạt động?',
    description: 'Chỉ chọn khi đã xác minh với hãng vận chuyển. Đơn sẽ giữ trạng thái hiện tại.',
    label: 'Ghi chú đối soát',
    confirm: 'Xác nhận còn hoạt động',
    cancel: 'Quay lại',
  },
} as const;

export function CancelOrderModal({ open, mode = 'request', orderCode, onClose, isSubmitting, onSubmit, error }: {
  open: boolean;
  mode?: Mode;
  orderCode: string;
  onClose: () => void;
  isSubmitting: boolean;
  onSubmit: (note: string) => void;
  error?: string;
}) {
  const id = useId();
  const form = useForm<{ note: string }>({
    resolver: zodResolver(orderNoteSchema),
    defaultValues: { note: '' },
    mode: 'onChange',
  });
  const { reset } = form;
  useEffect(() => { if (!open) reset({ note: '' }); }, [open, reset]);
  const content = CONFIG[mode];

  return <Modal open={open} onClose={onClose} title={content.title} description={content.description}
    size="md" closeOnBackdropClick={false} closeDisabled={isSubmitting}
    footer={<>
      <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>{content.cancel}</Button>
      <Button variant={mode === 'reconcile-active' ? 'primary' : 'danger'}
        form={id} type="submit" isLoading={isSubmitting} disabled={!form.formState.isValid || isSubmitting}>
        {content.confirm}
      </Button>
    </>}
  >
    <p className="mb-3 text-sm font-semibold text-gray-700 [overflow-wrap:anywhere]">Đơn #{orderCode}</p>
    {error && <p role="alert" className="mb-3 text-sm text-danger-700">{error}</p>}
    <FormProvider {...form}>
      <form id={id} onSubmit={(event) => void form.handleSubmit(({ note }) => onSubmit(note))(event)} noValidate>
        <FormField name="note" label={content.label} required multiline rows={3}
          placeholder="Ghi nội dung đã xác minh…" disabled={isSubmitting} />
      </form>
    </FormProvider>
  </Modal>;
}
