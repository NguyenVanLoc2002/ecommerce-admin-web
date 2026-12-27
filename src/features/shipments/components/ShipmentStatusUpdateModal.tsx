import { useEffect, useMemo } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import type { ShipmentStatus } from '@/shared/types/enums';
import {
  updateStatusSchema,
  type UpdateStatusFormValues,
} from '../schemas/updateStatusSchema';

import { allowedShipmentTransitions, shipmentStatusLabels } from '../utils/shipmentDisplay';

interface ShipmentStatusUpdateModalProps {
  open: boolean;
  onClose: () => void;
  currentStatus: ShipmentStatus;
  shipmentCode: string;
  isSubmitting: boolean;
  onSubmit: (values: UpdateStatusFormValues) => void;
}

export function ShipmentStatusUpdateModal({
  open,
  onClose,
  currentStatus,
  shipmentCode,
  isSubmitting,
  onSubmit,
}: ShipmentStatusUpdateModalProps) {
  const allowedStatuses = useMemo(
    () => allowedShipmentTransitions(currentStatus),
    [currentStatus],
  );
  const statusOptions = useMemo(
    () =>
      allowedStatuses.map((status) => ({
        value: status,
        label: shipmentStatusLabels[status],
      })),
    [allowedStatuses],
  );

  const form = useForm<UpdateStatusFormValues>({
    resolver: zodResolver(updateStatusSchema),
    defaultValues: {
      status: allowedStatuses[0],
      note: '',
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({ status: allowedStatuses[0], note: '' });
    }
  }, [allowedStatuses, form, open]);

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    form.reset();
    onClose();
  };

  const handleSubmit = () => {
    if (isSubmitting) {
      return;
    }

    void form.handleSubmit((values) => {
      if (allowedStatuses.includes(values.status)) onSubmit(values);
    })();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Cập nhật trạng thái vận đơn"
      description={`${shipmentCode} · Hiện tại: ${shipmentStatusLabels[currentStatus]}`}
      size="sm"
      closeOnBackdropClick={!isSubmitting}
      closeDisabled={isSubmitting}
      footer={
        allowedStatuses.length > 0 ? (
          <>
            <Button variant="secondary" size="sm" onClick={handleClose} disabled={isSubmitting}>
              Quay lại
            </Button>
            <Button size="sm" isLoading={isSubmitting} onClick={handleSubmit}>
              Xác nhận cập nhật
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={handleClose}>
            Đóng
          </Button>
        )
      }
    >
      {allowedStatuses.length === 0 ? (
        <p className="text-sm text-gray-500">
          Vận đơn này không còn trạng thái tiếp theo.
        </p>
      ) : (
        <FormProvider {...form}>
          <div className="space-y-4">
            <FormSelect
              name="status"
              label="Trạng thái mới"
              required
              options={statusOptions}
              disabled={isSubmitting}
            />
            <FormField
              name="note"
              label="Ghi chú trạng thái"
              placeholder="Ghi chú về thay đổi (không bắt buộc)"
              multiline
              rows={3}
              disabled={isSubmitting}
            />
          </div>
        </FormProvider>
      )}
    </Modal>
  );
}
