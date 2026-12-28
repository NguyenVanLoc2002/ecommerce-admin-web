import { getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useState } from 'react';
import { FormProvider, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { AppError } from '@/shared/types/api.types';
import { getWave3AdminErrorMessage } from '@/shared/utils/adminPhase3Errors';
import {
  createShipmentSchema,
  type CreateShipmentFormValues,
} from '../schemas/createShipmentSchema';
import type { Shipment } from '../types/shipment.types';

interface ShipmentEditModalProps {
  open: boolean;
  onClose: () => void;
  shipment: Shipment;
  isSubmitting: boolean;
  onSubmit: (values: CreateShipmentFormValues) => Promise<void>;
}

export function ShipmentEditModal({
  open,
  onClose,
  shipment,
  isSubmitting,
  onSubmit,
}: ShipmentEditModalProps) {
  const form = useForm<CreateShipmentFormValues>({
    resolver: zodResolver(createShipmentSchema),
    defaultValues: {
      orderId: shipment.orderId,
      carrierMode: shipment.carrierId ? 'configured' : 'manual',
      carrierId: shipment.carrierId,
      carrier: shipment.carrier,
      trackingNumber: shipment.trackingNumber,
      estimatedDeliveryDate: shipment.estimatedDeliveryDate,
      shippingFee: shipment.shippingFee === null ? null : String(shipment.shippingFee),
      carrierCost: shipment.carrierCost === null ? null : String(shipment.carrierCost),
      estimatedCarrierCost: shipment.estimatedCarrierCost === null ? null : String(shipment.estimatedCarrierCost),
      notes: shipment.note,
    },
  });
  const {
    clearErrors,
    formState: { errors },
    setError,
  } = form;
  const [review, setReview] = useState<CreateShipmentFormValues>();
  const rootError = errors.root?.server?.message;

  useEffect(() => {
    if (!open) {
      setReview(undefined);
      return;
    }

    clearErrors();
    form.reset({
      orderId: shipment.orderId,
      carrierMode: shipment.carrierId ? 'configured' : 'manual',
      carrierId: shipment.carrierId,
      carrier: shipment.carrier,
      trackingNumber: shipment.trackingNumber,
      estimatedDeliveryDate: shipment.estimatedDeliveryDate,
      shippingFee: shipment.shippingFee === null ? null : String(shipment.shippingFee),
      carrierCost: shipment.carrierCost === null ? null : String(shipment.carrierCost),
      estimatedCarrierCost: shipment.estimatedCarrierCost === null ? null : String(shipment.estimatedCarrierCost),
      notes: shipment.note,
    });
  }, [clearErrors, form, open, shipment]);

  const handleConfirm = async (values: CreateShipmentFormValues) => {
    if (isSubmitting) return;
    clearErrors();

    try {
      await onSubmit(values);
    } catch (error) {
      setReview(undefined);
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<CreateShipmentFormValues>, { message: getAdminFieldErrorMessage(message) });
          });
          return;
        }

        setError('root.server', { message: getWave3AdminErrorMessage(error, 'Không thể lưu chi tiết vận đơn.') });
        return;
      }

      setError('root.server', { message: 'Chưa xác nhận lưu thay đổi. Kiểm tra lại vận đơn.' });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={review ? "Xác nhận thay đổi vận đơn" : "Sửa chi tiết vận đơn"}
      description={`${shipment.shipmentCode} · Đơn ${shipment.orderCode}`}
      size="lg"
      closeDisabled={isSubmitting}
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={review ? () => setReview(undefined) : onClose} disabled={isSubmitting}>
            {review ? 'Xem lại biểu mẫu' : 'Quay lại'}
          </Button>
          {review ? (
            <Button type="button" isLoading={isSubmitting} onClick={() => void handleConfirm(review)}>Xác nhận lưu</Button>
          ) : <Button type="submit" form="shipment-edit-form" disabled={isSubmitting}>Xem lại</Button>}
        </>
      }
    >
      <FormProvider {...form}>
        {review ? (
          <dl className="grid grid-cols-2 gap-3 break-words text-sm">
            <div><dt className="text-gray-500">Mã theo dõi</dt><dd>{review.trackingNumber ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Dự kiến giao</dt><dd>{review.estimatedDeliveryDate ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Cước ghi trên vận đơn</dt><dd>{review.shippingFee ?? 'Giữ nguyên'}</dd></div>
            <div><dt className="text-gray-500">Chi phí hãng dự kiến</dt><dd>{review.estimatedCarrierCost ?? 'Giữ nguyên'}</dd></div>
            <div><dt className="text-gray-500">Chi phí hãng thực tế</dt><dd>{review.carrierCost ?? 'Giữ nguyên'}</dd></div>
            <div><dt className="text-gray-500">Ghi chú</dt><dd>{review.notes ?? '—'}</dd></div>
          </dl>
        ) : (
        <form id="shipment-edit-form" onSubmit={(event) => void form.handleSubmit(setReview)(event)} noValidate>
          <div className="space-y-4">
            {rootError && (
              <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                {rootError}
              </div>
            )}

            <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
              <p className="text-sm font-medium text-gray-900">Đơn liên kết</p>
              <p className="mt-1 font-mono text-xs text-gray-500">{shipment.orderCode}</p>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700">Đơn vị vận chuyển</p>
              <p className="break-words text-sm text-gray-600">{shipment.carrier ?? shipment.carrierCode ?? '—'}</p>
              <p className="mt-1 text-xs text-gray-500">Không đổi đơn vị vận chuyển sau khi tạo.</p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                name="trackingNumber"
                label="Mã theo dõi"
                placeholder="Ví dụ VT123456789VN"
                disabled={isSubmitting}
              />
              <FormField
                name="estimatedDeliveryDate"
                label="Dự kiến giao"
                type="date"
                disabled={isSubmitting}
              />
              <FormField
                name="shippingFee"
                label="Cước ghi trên vận đơn"
                type="number"
                placeholder="Để trống để giữ nguyên"
                hint="Không đổi cước khách lúc đặt hay tổng tiền đơn."
                disabled={isSubmitting}
              />
              <FormField
                name="estimatedCarrierCost"
                label="Chi phí hãng dự kiến"
                type="number"
                placeholder="Ước tính, không bắt buộc"
                disabled={isSubmitting}
              />
              <FormField
                name="carrierCost"
                label="Chi phí hãng thực tế"
                type="number"
                placeholder="Nhập số tiền đã xác nhận"
                hint="Để trống khi chưa có chứng từ chi phí."
                disabled={isSubmitting}
              />
            </div>

            <FormField
              name="notes"
              label="Ghi chú"
              multiline
              rows={4}
              placeholder="Ghi chú nội bộ…"
              disabled={isSubmitting}
            />
          </div>
        </form>)}
      </FormProvider>
    </Modal>
  );
}
