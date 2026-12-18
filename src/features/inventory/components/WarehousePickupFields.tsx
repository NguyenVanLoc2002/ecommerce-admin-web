import { useFormContext, useWatch } from 'react-hook-form';
import { FormField } from '@/shared/components/form/FormField';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Textarea } from '@/shared/components/ui/Textarea';
import type { WarehouseFormValues } from '../schemas/warehouseSchema';
import type { Warehouse } from '../types/inventory.types';
import { readPickupCoordinates, warehouseFormDefaults } from '../utils/warehousePickup';
import { WarehouseAddressSuggestions } from './WarehouseAddressSuggestions';
import { WarehousePickupCopy } from './WarehousePickupCopy';

const PICKUP_COORDINATE_FIELDS = [
  { name: 'pickupLat', label: 'Vĩ độ điểm lấy hàng', placeholder: '10.77689' },
  { name: 'pickupLng', label: 'Kinh độ điểm lấy hàng', placeholder: '106.70081' },
] as const;

export function WarehousePickupFields({
  warehouseId,
  disabled,
}: {
  warehouseId?: string;
  disabled: boolean;
}) {
  const {
    control,
    clearErrors,
    register,
    getValues,
    setValue,
    formState: { errors },
  } = useFormContext<WarehouseFormValues>();
  const [address, latitude, longitude, confirmed, name, phone, status, location] = useWatch({
    control,
    name: [
      'pickupAddress',
      'pickupLat',
      'pickupLng',
      'pickupCoordinatesVerified',
      'pickupContactName',
      'pickupContactPhone',
      'status',
      'location',
    ],
  });
  const pin = readPickupCoordinates(latitude, longitude);
  const verified = Boolean(address.trim() && pin && confirmed);
  const missing = [
    !address.trim() && 'địa chỉ lấy hàng',
    !name.trim() && 'người liên hệ',
    !phone.trim() && 'số điện thoại liên hệ',
    !verified && 'tọa độ đã xác nhận',
  ].filter(Boolean);
  const addressField = register('pickupAddress');
  const setConfirmed = (value: boolean) =>
    setValue('pickupCoordinatesVerified', value, { shouldDirty: true });
  const clearPin = () => {
    setValue('pickupLat', '', { shouldDirty: true });
    setValue('pickupLng', '', { shouldDirty: true });
    setConfirmed(false);
    clearErrors(['pickupLat', 'pickupLng']);
  };
  const changeAddress = (value: string) => {
    if (value.trim() !== getValues('pickupAddress').trim()) clearPin();
    setValue('pickupAddress', value, { shouldDirty: true, shouldValidate: true });
  };
  const applySnapshot = (source: Warehouse, keepContact: boolean) => {
    const snapshot = warehouseFormDefaults(source);
    changeAddress(snapshot.pickupAddress);
    setValue('pickupShortAddress', snapshot.pickupShortAddress, { shouldDirty: true });
    if (!keepContact) {
      setValue('pickupContactName', snapshot.pickupContactName, { shouldDirty: true });
      setValue('pickupContactPhone', snapshot.pickupContactPhone, { shouldDirty: true });
    }
    clearPin();
    setValue('pickupLat', snapshot.pickupLat, { shouldDirty: true });
    setValue('pickupLng', snapshot.pickupLng, { shouldDirty: true });
  };

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
      <h2 className="text-base font-semibold text-gray-900">Thông tin lấy hàng</h2>
      <div className="flex flex-col items-start gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || !location.trim()}
          onClick={() => changeAddress(location)}
        >
          Dùng địa chỉ của kho này
        </Button>
        <WarehousePickupCopy
          warehouseId={warehouseId}
          disabled={disabled}
          onApply={applySnapshot}
        />
      </div>
      <WarehouseAddressSuggestions disabled={disabled} onApply={changeAddress} />
      <div className="space-y-1.5">
        <label htmlFor="pickupAddress" className="text-sm font-medium text-gray-700">
          Địa chỉ lấy hàng
        </label>
        <Textarea
          {...addressField}
          id="pickupAddress"
          rows={2}
          disabled={disabled}
          error={Boolean(errors.pickupAddress)}
          aria-invalid={Boolean(errors.pickupAddress)}
          aria-describedby={errors.pickupAddress ? 'pickupAddress-error' : undefined}
          onChange={(event) => changeAddress(event.target.value)}
        />
        {errors.pickupAddress && (
          <p id="pickupAddress-error" className="text-xs text-danger-600">
            {errors.pickupAddress.message}
          </p>
        )}
      </div>
      <FormField name="pickupShortAddress" label="Địa chỉ lấy hàng ngắn" disabled={disabled} />
      <div className="grid gap-4 md:grid-cols-2">
        <FormField name="pickupContactName" label="Người liên hệ lấy hàng" disabled={disabled} />
        <FormField name="pickupContactPhone" label="Số điện thoại lấy hàng" disabled={disabled} />
        {PICKUP_COORDINATE_FIELDS.map(({ name: fieldName, label, placeholder }) => {
          const field = register(fieldName);
          const error = errors[fieldName];
          return (
            <div key={fieldName} className="space-y-1.5">
              <label htmlFor={fieldName} className="text-sm font-medium text-gray-700">
                {label}
              </label>
              <Input
                {...field}
                id={fieldName}
                inputMode="decimal"
                placeholder={placeholder}
                disabled={disabled}
                error={Boolean(error)}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${fieldName}-error` : undefined}
                onChange={(event) => {
                  setConfirmed(false);
                  void field.onChange(event);
                }}
              />
              {error && (
                <p id={`${fieldName}-error`} className="text-xs text-danger-600">
                  {error.message}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-sm text-gray-600">
        Kiểm tra tọa độ khớp với địa chỉ lấy hàng trước khi xác nhận. Nếu lưu khi chưa xác nhận, địa chỉ vẫn được lưu nhưng không kèm tọa độ.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || !pin || !address.trim() || verified}
          onClick={() => setConfirmed(true)}
        >
          Xác nhận tọa độ lấy hàng
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || (!latitude && !longitude)}
          onClick={clearPin}
        >
          Xóa tọa độ
        </Button>
      </div>
      <div
        role="status"
        className="space-y-1 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700"
      >
        <p className="font-medium">{verified ? 'Đã xác nhận tọa độ' : 'Chưa xác nhận tọa độ'}</p>
        {status !== 'ACTIVE' && (
          <p>Kho đã ngừng hoạt động nên không thể đặt chuyến AhaMove.</p>
        )}
        {status === 'ACTIVE' && missing.length > 0 && (
          <p>Chưa thể đặt chuyến AhaMove. Cần bổ sung: {missing.join(', ')}.</p>
        )}
      </div>
    </section>
  );
}
