import { Badge } from '@/shared/components/ui/Badge';
import type { CustomerGender, CustomerStatus } from '../types/customer.types';
import { customerGenderLabels, customerStatusLabels } from './customerDisplay';

const statusVariantMap: Record<CustomerStatus, 'success' | 'warning' | 'danger'> = {
  ACTIVE: 'success',
  INACTIVE: 'warning',
  LOCKED: 'danger',
};

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  return <Badge variant={statusVariantMap[status]} className="whitespace-nowrap">
    <span aria-hidden className="size-1.5 rounded-full bg-current" />{customerStatusLabels[status]}
  </Badge>;
}

export function CustomerGenderBadge({ gender }: { gender: CustomerGender | null }) {
  return <span className="text-sm text-gray-700">{gender ? customerGenderLabels[gender] : '—'}</span>;
}
