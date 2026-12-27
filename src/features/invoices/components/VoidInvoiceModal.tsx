import { useEffect } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { voidInvoiceSchema, type VoidInvoiceFormValues } from '../schemas/voidInvoiceSchema';

interface VoidInvoiceModalProps {
  open: boolean;
  invoiceCode: string;
  onClose: () => void;
  isSubmitting: boolean;
  onSubmit: (note: string) => void;
}

export function VoidInvoiceModal({
  open,
  invoiceCode,
  onClose,
  isSubmitting,
  onSubmit,
}: VoidInvoiceModalProps) {
  const form = useForm<VoidInvoiceFormValues>({
    resolver: zodResolver(voidInvoiceSchema),
    defaultValues: { note: '' },
    mode: 'onChange',
  });

  useEffect(() => {
    if (!open) form.reset({ note: '' });
  }, [open, form]);

  const isConfirmDisabled = !form.formState.isValid || isSubmitting;

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    form.reset({ note: '' });
    onClose();
  };

  const handleSubmit = (values: VoidInvoiceFormValues) => {
    if (isSubmitting) {
      return;
    }

    onSubmit(values.note);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Xác nhận vô hiệu hóa"
      description={`Hóa đơn ${invoiceCode} sẽ được đánh dấu vô hiệu. Thao tác không thể hoàn tác và không tính lại dữ liệu lịch sử.`}
      size="md"
      closeOnBackdropClick={false}
      closeDisabled={isSubmitting}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={isSubmitting}>
            Quay lại
          </Button>
          <Button
            variant="danger"
            form="void-invoice-form"
            type="submit"
            isLoading={isSubmitting}
            disabled={isConfirmDisabled}
          >
            Xác nhận vô hiệu hóa
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="void-invoice-form"
          onSubmit={(event) => {
            void form.handleSubmit(handleSubmit)(event);
          }}
          noValidate
        >
          <FormField
            name="note"
            label="Lý do vô hiệu hóa"
            required
            multiline
            rows={3}
            placeholder="Nhập lý do để lưu cùng hồ sơ…"
            disabled={isSubmitting}
          />
        </form>
      </FormProvider>
    </Modal>
  );
}
