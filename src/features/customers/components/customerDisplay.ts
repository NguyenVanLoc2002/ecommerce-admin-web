import type { AdminCustomer, CustomerGender, CustomerStatus } from '../types/customer.types';

export function customerName(customer: AdminCustomer) {
  return [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim() || customer.email;
}

export const customerStatusLabels: Record<CustomerStatus, string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  LOCKED: 'Đã khóa',
};
export const customerGenderLabels: Record<CustomerGender, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};
