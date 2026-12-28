import { useEffect } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FormField } from '@/shared/components/form/FormField';
import {
  cancelShipmentProviderSchema,
  type CancelShipmentProviderFormValues,
} from '../schemas/cancelShipmentProviderSchema';

interface CancelShipmentProviderModalProps {
  open: boolean;
  shipmentCode: string;
  onClose: () => void;
  isSubmitting: boolean;
  onSubmit: (values: CancelShipmentProviderFormValues) => void;
}

export function CancelShipmentProviderModal({
  open,
  shipmentCode,
  onClose,
  isSubmitting,
  onSubmit,
}: CancelShipmentProviderModalProps) {
  const form = useForm<CancelShipmentProviderFormValues>({
    resolver: zodResolver(cancelShipmentProviderSchema),
    defaultValues: {
      reason: '',
    },
    mode: 'onChange',
  });

  useEffect(() => {
    if (!open) {
      form.reset({ reason: '' });
    }
  }, [form, open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yêu cầu hủy vận đơn phía hãng?"
      description={`${shipmentCode} · Vận đơn chưa được hủy cho tới khi có xác nhận phù hợp từ hệ thống.`}
      size="md"
      closeOnBackdropClick={false}
      closeDisabled={isSubmitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Quay lại
          </Button>
          <Button
            variant="danger"
            form="cancel-provider-shipment-form"
            type="submit"
            isLoading={isSubmitting}
            disabled={!form.formState.isValid || isSubmitting}
          >
            Gửi yêu cầu hủy
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="cancel-provider-shipment-form"
          onSubmit={(event) => {
            void form.handleSubmit(onSubmit)(event);
          }}
          noValidate
        >
          <FormField
            name="reason"
            label="Lý do hủy phía hãng"
            required
            multiline
            rows={3}
            placeholder="Nhập lý do hủy để đối chiếu"
            disabled={isSubmitting}
          />
        </form>
      </FormProvider>
    </Modal>
  );
}
