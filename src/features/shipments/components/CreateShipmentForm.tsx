import { useEffect, useState } from 'react';
import { Controller, FormProvider, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { useShipmentCarrierOptions } from '../hooks/useShipmentCarrierOptions';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { FormField } from '@/shared/components/form/FormField';
import { formatMoney } from '@/shared/utils/formatMoney';
import { AppError } from '@/shared/types/api.types';
import { cn } from '@/shared/utils/cn';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { Modal } from '@/shared/components/ui/Modal';
import {
  createShipmentSchema,
  type CreateShipmentFormValues,
} from '../schemas/createShipmentSchema';
import type { ShipmentOrderReference } from '../types/shipment.types';
import { getOrderShipmentEligibilityMessage } from '@/shared/utils/orderShipmentEligibility';

const DEFAULT_VALUES: CreateShipmentFormValues = {
  orderId: '',
  carrierMode: 'manual',
  carrierId: null,
  carrier: null,
  trackingNumber: null,
  estimatedDeliveryDate: null,
  shippingFee: null,
  estimatedCarrierCost: null,
  carrierCost: null,
  checkoutCarrierId: null,
  checkoutCarrierName: null,
  overrideReasonCode: null,
  overrideNote: null,
  notes: null,
};

interface CreateShipmentFormProps {
  defaultOrderId?: string;
  order?: ShipmentOrderReference;
  orderLoading?: boolean;
  orderError?: boolean;
  onRetryOrder?: () => void;
  isSubmitting: boolean;
  canReadCarrier: boolean;
  canOverrideCarrier: boolean;
  onSubmit: (values: CreateShipmentFormValues) => Promise<void>;
  onCancel: () => void;
}

function ModeButton({
  active,
  title,
  description,
  disabled = false,
  onClick,
}: {
  active: boolean;
  title: string;
  description: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'rounded-lg border px-4 py-3 text-left transition-colors',
        active
          ? 'border-primary-500 bg-primary-50'
          : disabled
            ? 'cursor-not-allowed border-gray-200 bg-gray-50 opacity-60'
            : 'border-gray-200 bg-white hover:border-gray-300',
      )}
    >
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      <p className="mt-1 text-xs text-gray-500">{description}</p>
    </button>
  );
}

export function CreateShipmentForm({
  defaultOrderId,
  order,
  orderLoading = false,
  orderError = false,
  onRetryOrder,
  isSubmitting,
  canOverrideCarrier,
  canReadCarrier,
  onSubmit,
  onCancel,
}: CreateShipmentFormProps) {
  const hasOrderCarrierSnapshot = Boolean(order?.carrierId || order?.carrierName);
  const [review, setReview] = useState<CreateShipmentFormValues>();
  const form = useForm<CreateShipmentFormValues>({
    resolver: zodResolver(createShipmentSchema),
    defaultValues: {
      ...DEFAULT_VALUES,
      orderId: defaultOrderId ?? '',
      checkoutCarrierId: order?.carrierId ?? null,
      checkoutCarrierName: order?.carrierName ?? null,
      carrierMode: hasOrderCarrierSnapshot ? 'orderSnapshot' : 'manual',
    },
  });
  const {
    clearErrors,
    formState: { errors },
    reset,
    setError,
    watch,
  } = form;
  const carrierMode = watch('carrierMode');
  const selectedCarrierId = watch('carrierId');
  const selectedCarrierName = watch('carrier');
  const overrideReasonCode = watch('overrideReasonCode');
  const requestedCarrierId = carrierMode === 'orderSnapshot'
    ? order?.carrierId
    : carrierMode === 'configured' ? selectedCarrierId : null;
  const hasCheckoutCarrierSnapshot = Boolean(order?.carrierId || order?.carrierName);
  const isCarrierOverride = hasCheckoutCarrierSnapshot && carrierMode !== 'orderSnapshot'
    && (carrierMode === 'configured'
      ? requestedCarrierId !== order?.carrierId
      : Boolean(order?.carrierId)
        || selectedCarrierName?.trim() !== order?.carrierName?.trim());
  const { data: carrierOptionsData, isLoading: carriersLoading } = useShipmentCarrierOptions(canReadCarrier && carrierMode === 'configured');
  const carrierOptions = carrierOptionsData?.items ?? [];
  const selectedCarrier = carrierOptions.find((carrier) => carrier.id === selectedCarrierId);
  const rootError = errors.root?.server?.message;
  const eligibilityMessage = order && getOrderShipmentEligibilityMessage(order)
    ? order.status !== 'PROCESSING' ? 'Chỉ được tạo vận đơn cho đơn đang xử lý.'
      : 'Đơn thanh toán trực tuyến phải ở trạng thái đã thanh toán đầy đủ trước khi giao.'
    : null;
  const orderUnavailable = Boolean(defaultOrderId) && (!order || orderError);
  const cannotSubmit = isSubmitting || orderLoading || orderUnavailable || Boolean(eligibilityMessage);

  useBeforeUnload(form.formState.isDirty, 'Rời trang mà không tạo vận đơn?');

  useEffect(() => {
    const currentValues = form.getValues();
    const shouldPromoteToSnapshotMode =
      Boolean(defaultOrderId) &&
      hasOrderCarrierSnapshot &&
      currentValues.carrierMode === 'manual' &&
      !currentValues.carrier &&
      !currentValues.carrierId;

    reset({
      ...currentValues,
      orderId: defaultOrderId ?? currentValues.orderId,
      checkoutCarrierId: order?.carrierId ?? null,
      checkoutCarrierName: order?.carrierName ?? null,
      carrierMode:
        currentValues.carrierMode === 'orderSnapshot' && !hasOrderCarrierSnapshot
          ? 'manual'
          : shouldPromoteToSnapshotMode
            ? 'orderSnapshot'
          : currentValues.carrierMode === 'configured' || currentValues.carrierMode === 'manual'
            ? currentValues.carrierMode
            : hasOrderCarrierSnapshot
              ? 'orderSnapshot'
              : 'manual',
    });
  }, [defaultOrderId, form, hasOrderCarrierSnapshot, order?.carrierId, order?.carrierName, reset]);

  const handleConfirm = async (values: CreateShipmentFormValues) => {
    clearErrors();

    try {
      await onSubmit(values);
    } catch (error) {
      setReview(undefined);
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<CreateShipmentFormValues>, { message });
          });
          return;
        }

        setError('root.server', { message: error.message });
        return;
      }

      setError('root.server', { message: 'Chưa xác nhận được kết quả. Hãy kiểm tra đơn liên kết trước khi gửi lại.' });
    }
  };

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          if (isSubmitting) {
            event.preventDefault();
            return;
          }

          void form.handleSubmit((values) => { if (!cannotSubmit) setReview(values); })(event);
        }}
        noValidate
      >
        <div className="space-y-5">
          {rootError && (
            <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
              {rootError}
            </div>
          )}

          {orderUnavailable && !orderLoading && (
            <div className="rounded-md border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800" role="alert">
              Không tải được đơn. Hãy tải lại trước khi tạo vận đơn.
              {orderError && (
                <Button className="ml-3" size="sm" variant="secondary" type="button" onClick={onRetryOrder}>
                  Thử lại
                </Button>
              )}
            </div>
          )}
          {eligibilityMessage && (
            <div className="rounded-md border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800" role="status">
              {eligibilityMessage}
            </div>
          )}

          <div>
            <h3 className="mb-4 text-sm font-semibold text-gray-900">Đơn cần giao</h3>
            <FormField
              name="orderId"
              label="ID đơn"
              required
              placeholder="Nhập UUID của đơn"
              hint="ID đơn được đối chiếu với bản ghi đã tải."
              disabled={isSubmitting || Boolean(defaultOrderId)}
            />
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h3 className="mb-4 text-sm font-semibold text-gray-900">Đơn vị vận chuyển và theo dõi</h3>
            <div className="space-y-4">
              <Controller
                control={form.control}
                name="carrierMode"
                render={({ field }) => (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Cách tạo vận đơn</label>
                    <div className={cn('grid grid-cols-1 gap-3', hasOrderCarrierSnapshot ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
                      {hasOrderCarrierSnapshot && (
                        <ModeButton
                          active={field.value === 'orderSnapshot'}
                          title="Dùng đơn vị lúc đặt hàng"
                          description="Dùng đơn vị ghi trong snapshot lúc đặt."
                          onClick={() => field.onChange('orderSnapshot')}
                        />
                      )}
                      <ModeButton
                        active={field.value === 'configured'}
                        title="Dùng đơn vị đã cấu hình"
                        description="Chọn đơn vị đang hoạt động."
                        disabled={!canReadCarrier || orderLoading || (hasOrderCarrierSnapshot && !canOverrideCarrier)}
                        onClick={() => field.onChange('configured')}
                      />
                      <ModeButton
                        active={field.value === 'manual'}
                        title="Vận chuyển thủ công"
                        description="Theo dõi nội bộ bởi nhân viên."
                        disabled={orderLoading || (hasOrderCarrierSnapshot && !canOverrideCarrier)}
                        onClick={() => field.onChange('manual')}
                      />
                    </div>
                  </div>
                )}
              />

              {carrierMode === 'orderSnapshot' && order ? (
                <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">
                      {order.carrierName ?? 'Đơn vị lúc đặt'}
                    </span>
                    {order.carrierCode && <Badge variant="default">{order.carrierCode}</Badge>}
                    {order.carrierProviderType && (
                      <Badge variant="info">{formatEnumLabel(order.carrierProviderType)}</Badge>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    The backend will resolve the carrier from this order when you leave carrier fields blank.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-600">
                    <span>Order #{order.orderCode}</span>
                    <span>Checkout shipping fee {formatMoney(order.shippingFee)}</span>
                    {orderLoading && <span>Refreshing order snapshot...</span>}
                  </div>
                </div>
              ) : carrierMode === 'configured' ? (
                <Controller
                  control={form.control}
                  name="carrierId"
                  render={({ field, fieldState }) => (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="shipment-carrier-select" className="text-sm font-medium text-gray-700">
                        Đơn vị vận chuyển
                        <span className="ml-0.5 text-danger-500">*</span>
                      </label>
                      <Select
                        id="shipment-carrier-select"
                        value={field.value ?? ''}
                        onChange={(event) => field.onChange(event.target.value || null)}
                        error={Boolean(fieldState.error)}
                        disabled={isSubmitting}
                        options={[
                          { value: '', label: carriersLoading ? 'Đang tải đơn vị…' : 'Chọn đơn vị' },
                          ...carrierOptions.map((carrier) => ({
                            value: carrier.id,
                            label: `${carrier.name} (${formatEnumLabel(carrier.providerType)})${carrier.configEnabled ? '' : ' · cấu hình tắt'}`,
                            disabled: !carrier.configEnabled,
                          })),
                        ]}
                      />
                      {selectedCarrier && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Badge variant="info">{formatEnumLabel(selectedCarrier.providerType)}</Badge>
                          <Badge variant={selectedCarrier.configEnabled ? 'success' : 'warning'}>
                            {selectedCarrier.configEnabled ? 'Cấu hình hoạt động' : 'Cấu hình tắt'}
                          </Badge>
                        </div>
                      )}
                      {!fieldState.error && (
                        <p className="text-xs text-gray-500">
                          Active carriers come from the carrier catalog. Unconfigured ones remain visible but cannot be selected here.
                        </p>
                      )}
                      {fieldState.error && (
                        <p className="text-xs text-danger-600">{fieldState.error.message}</p>
                      )}
                    </div>
                  )}
                />
              ) : (
                <FormField
                  name="carrier"
                  label="Tên đơn vị vận chuyển"
                  required
                  placeholder="e.g. ViettelPost, GHTK, GHN"
                  hint="Vận chuyển thủ công name for the legacy shipment flow."
                  disabled={isSubmitting}
                />
              )}

              {isCarrierOverride && canOverrideCarrier && (
                <div className="space-y-3 rounded-lg border border-warning-200 bg-warning-50 p-4">
                  <p className="text-sm font-semibold text-gray-900">Đổi đơn vị vận chuyển</p>
                  <p className="text-xs text-gray-600">
                    Đơn vị đã chọn khác lúc đặt. Lý do và đơn vị cũ sẽ được lưu để đối soát.
                  </p>
                  <Controller
                    control={form.control}
                    name="overrideReasonCode"
                    render={({ field, fieldState }) => (
                      <div className="space-y-1.5">
                        <label htmlFor="shipment-override-reason" className="text-sm font-medium text-gray-700">
                          Lý do <span className="text-danger-500">*</span>
                        </label>
                        <Select
                          id="shipment-override-reason"
                          value={field.value ?? ''}
                          onChange={(event) => field.onChange(event.target.value || null)}
                          error={Boolean(fieldState.error)}
                          disabled={isSubmitting}
                          options={[
                            { value: '', label: 'Chọn lý do' },
                            { value: 'CHECKOUT_CARRIER_UNAVAILABLE', label: 'Đơn vị lúc đặt không khả dụng' },
                            { value: 'CUSTOMER_REQUEST', label: 'Yêu cầu của khách' },
                            { value: 'SERVICE_ISSUE', label: 'Sự cố dịch vụ' },
                            { value: 'COST_CHANGE', label: 'Thay đổi chi phí' },
                            { value: 'OTHER', label: 'Khác' },
                          ]}
                        />
                        {fieldState.error && <p className="text-xs text-danger-600">{fieldState.error.message}</p>}
                      </div>
                    )}
                  />
                  {overrideReasonCode === 'OTHER' && (
                    <FormField
                      name="overrideNote"
                      label="Chi tiết lý do"
                      required
                      placeholder="Nhập lý do đổi đơn vị vận chuyển"
                      disabled={isSubmitting}
                    />
                  )}
                </div>
              )}

              <FormField
                name="trackingNumber"
                label="Mã theo dõi"
                placeholder={
                  carrierMode === 'configured'
                    ? 'Có thể để trống nếu hãng hỗ trợ cấp mã'
                    : 'e.g. VT123456789VN'
                }
                hint={
                  carrierMode === 'configured'
                    ? 'Một số hãng hỗ trợ tự cấp mã theo dõi.'
                    : 'Nhập mã theo dõi nếu đã có.'
                }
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
                placeholder="Để trống để dùng mặc định"
                hint="Không sửa cước lúc đặt hoặc tổng tiền đơn."
                disabled={isSubmitting}
              />
              <FormField
                name="estimatedCarrierCost"
                label="Chi phí hãng dự kiến"
                type="number"
                placeholder="Ước tính, không bắt buộc"
                hint="Không phải chi phí đã chốt."
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <FormField
              name="notes"
              label="Ghi chú"
              placeholder="Ghi chú nội bộ về vận đơn…"
              multiline
              rows={3}
              disabled={isSubmitting}
            />
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              Quay lại
            </Button>
            <Button type="submit" isLoading={isSubmitting} disabled={cannotSubmit}>
              {isSubmitting ? 'Đang tạo…' : 'Xem lại trước khi tạo'}
            </Button>
          </div>
        </div>
      </form>
      <Modal open={review !== undefined} onClose={() => setReview(undefined)} closeDisabled={isSubmitting}
        closeOnBackdropClick={false} title="Xác nhận tạo vận đơn" description="Kiểm tra đơn và thông tin sẽ gửi. Không thay đổi snapshot lúc đặt hàng."
        footer={<>
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={() => setReview(undefined)}>Quay lại</Button>
          <Button type="button" disabled={cannotSubmit} isLoading={isSubmitting} onClick={() => { if (review && !cannotSubmit) void handleConfirm(review); }}>Xác nhận tạo</Button>
        </>}>
        {review && (
          <dl className="grid grid-cols-2 gap-3 break-words text-sm">
            <div><dt className="text-gray-500">Đơn</dt><dd>{order?.orderCode ?? review.orderId}</dd></div>
            <div><dt className="text-gray-500">Đơn vị vận chuyển</dt><dd>{review.carrierMode === 'orderSnapshot' ? order?.carrierName ?? 'Đơn vị lúc đặt' : selectedCarrier?.name ?? review.carrier ?? 'Vận chuyển thủ công'}</dd></div>
            <div><dt className="text-gray-500">Mã theo dõi</dt><dd>{review.trackingNumber || '—'}</dd></div>
            <div><dt className="text-gray-500">Cước ghi trên vận đơn</dt><dd className="tabular-nums">{review.shippingFee ? formatMoney(Number(review.shippingFee)) : '—'}</dd></div>
          </dl>
        )}
      </Modal>
    </FormProvider>
  );
}
