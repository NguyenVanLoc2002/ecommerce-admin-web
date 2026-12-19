import { useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { SoftDeleteFilter } from '@/shared/components/ui/SoftDeleteFilter';
import { SoftDeleteState } from '@/shared/types/api.types';
import { customerGenderLabels, customerStatusLabels } from './customerDisplay';
import {
  CUSTOMER_GENDER_VALUES,
  CUSTOMER_STATUS_VALUES,
} from '../schemas/customerSchema';
import type {
  AdminCustomerFilter,
  CustomerGender,
  CustomerStatus,
} from '../types/customer.types';

const STATUS_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  ...CUSTOMER_STATUS_VALUES.map((status) => ({
    value: status,
    label: customerStatusLabels[status],
  })),
];

const GENDER_OPTIONS = [
  { value: '', label: 'Tất cả giới tính' },
  ...CUSTOMER_GENDER_VALUES.map((gender) => ({
    value: gender,
    label: customerGenderLabels[gender],
  })),
];

interface CustomerFiltersDrawerProps {
  open: boolean;
  onClose: () => void;
  filters: AdminCustomerFilter;
  onApply: (updates: Partial<AdminCustomerFilter>) => void;
  onReset: () => void;
}

interface LocalState {
  email: string;
  phoneNumber: string;
  status: CustomerStatus | '';
  gender: CustomerGender | '';
  minLoyaltyPoints: string;
  maxLoyaltyPoints: string;
  dateFrom: string;
  dateTo: string;
  deletedState: SoftDeleteState;
}

function initialLocalState(filters: AdminCustomerFilter): LocalState {
  return {
    email: filters.email ?? '',
    phoneNumber: filters.phoneNumber ?? '',
    status: (filters.status as CustomerStatus) ?? '',
    gender: (filters.gender as CustomerGender) ?? '',
    minLoyaltyPoints:
      filters.minLoyaltyPoints !== undefined
        ? String(filters.minLoyaltyPoints)
        : '',
    maxLoyaltyPoints:
      filters.maxLoyaltyPoints !== undefined
        ? String(filters.maxLoyaltyPoints)
        : '',
    dateFrom: filters.dateFrom ?? '',
    dateTo: filters.dateTo ?? '',
    deletedState: filters.deletedState ?? SoftDeleteState.ACTIVE,
  };
}

function parseLoyaltyPoints(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647 ? value : undefined;
}

export function CustomerFiltersDrawer(props: CustomerFiltersDrawerProps) {
  return props.open ? <OpenCustomerFiltersDrawer {...props} /> : null;
}

function OpenCustomerFiltersDrawer({
  onClose,
  filters,
  onApply,
  onReset,
}: CustomerFiltersDrawerProps) {
  const [local, setLocal] = useState<LocalState>(() => initialLocalState(filters));

  const [validation, setValidation] = useState('');
  const handleApply = () => {
    const min = parseLoyaltyPoints(local.minLoyaltyPoints);
    const max = parseLoyaltyPoints(local.maxLoyaltyPoints);
    if ((local.minLoyaltyPoints && min == null) || (local.maxLoyaltyPoints && max == null)) {
      setValidation('Điểm phải là số nguyên từ 0 đến 2.147.483.647.');
      return;
    }
    if (min != null && max != null && min > max) {
      setValidation('Điểm tối đa không thể thấp hơn điểm tối thiểu.');
      return;
    }
    if (local.dateFrom && local.dateTo && local.dateFrom > local.dateTo) {
      setValidation('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
      return;
    }
    onApply({
      email: local.email.trim() || undefined,
      phoneNumber: local.phoneNumber.trim() || undefined,
      status: local.status || undefined,
      gender: local.gender || undefined,
      minLoyaltyPoints: min,
      maxLoyaltyPoints: max,
      dateFrom: local.dateFrom || undefined,
      dateTo: local.dateTo || undefined,
      deletedState: local.deletedState,
      page: 0,
    });
    onClose();
  };

  const handleReset = () => {
    onReset();
    onClose();
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Lọc khách hàng"
      size="md"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={handleReset}>
            Đặt lại
          </Button>
          <Button size="sm" onClick={handleApply}>
            Áp dụng bộ lọc
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {validation && <p className="text-sm text-danger-700" role="alert">{validation}</p>}
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Field label="Email">
          <Input
            value={local.email}
            onChange={(event) => setLocal((prev) => ({ ...prev, email: event.target.value }))}
            placeholder="Tìm theo email"
          />
        </Field>

        <Field label="Điện thoại">
          <Input
            value={local.phoneNumber}
            onChange={(event) =>
              setLocal((prev) => ({ ...prev, phoneNumber: event.target.value }))
            }
            placeholder="Tìm theo điện thoại"
          />
        </Field>

        <Field label="Tình trạng tài khoản">
          <Select
            options={STATUS_OPTIONS}
            value={local.status}
            onChange={(event) =>
              setLocal((prev) => ({
                ...prev,
                status: (event.target.value as CustomerStatus) || '',
              }))
            }
          />
        </Field>

        <Field label="Giới tính">
          <Select
            options={GENDER_OPTIONS}
            value={local.gender}
            onChange={(event) =>
              setLocal((prev) => ({
                ...prev,
                gender: (event.target.value as CustomerGender) || '',
              }))
            }
          />
        </Field>

        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field label="Điểm tối thiểu">
            <Input
              type="number"
              min={0}
              value={local.minLoyaltyPoints}
              onChange={(event) =>
                setLocal((prev) => ({ ...prev, minLoyaltyPoints: event.target.value }))
              }
              placeholder="0"
            />
          </Field>
          <Field label="Điểm tối đa">
            <Input
              type="number"
              min={0}
              value={local.maxLoyaltyPoints}
              onChange={(event) =>
                setLocal((prev) => ({ ...prev, maxLoyaltyPoints: event.target.value }))
              }
              placeholder="Không giới hạn"
            />
          </Field>
        </div>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field label="Ngày tạo từ">
            <Input
              type="date"
              value={local.dateFrom}
              onChange={(event) =>
                setLocal((prev) => ({ ...prev, dateFrom: event.target.value }))
              }
            />
          </Field>
          <Field label="Ngày tạo đến">
            <Input
              type="date"
              value={local.dateTo}
              onChange={(event) =>
                setLocal((prev) => ({ ...prev, dateTo: event.target.value }))
              }
            />
          </Field>
        </div>

        <Field label="Phạm vi bản ghi">
          <SoftDeleteFilter
            value={local.deletedState}
            onChange={(value) => setLocal((prev) => ({ ...prev, deletedState: value }))}
          />
        </Field>
      </div>
    </Drawer>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
      {label}{children}
    </label>
  );
}
