import { z } from 'zod';

const PHONE_REGEX = /^(0|\+84)[3-9][0-9]{8}$/;

export const CUSTOMER_STATUS_VALUES = ['ACTIVE', 'INACTIVE', 'LOCKED'] as const;
export const CUSTOMER_GENDER_VALUES = ['MALE', 'FEMALE', 'OTHER'] as const;

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .max(max, `Không được quá ${max} ký tự.`)
    .optional()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed ? trimmed : undefined;
    });

const optionalPhoneNumber = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  })
  .refine((value) => !value || PHONE_REGEX.test(value), {
    message: 'Số điện thoại phải có dạng 0xxxxxxxxx hoặc +84xxxxxxxxx.',
  });

const optionalIsoDate = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  })
  .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), {
    message: 'Ngày sinh phải theo định dạng năm-tháng-ngày (YYYY-MM-DD).',
  });

const optionalUrl = z
  .string()
  .max(500, 'Đường dẫn ảnh đại diện không được quá 500 ký tự.')
  .optional()
  .transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    return value.trim();
  });

export const updateCustomerSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên.')
    .max(100, 'Tên không được quá 100 ký tự.'),
  lastName: optionalTrimmedString(100),
  phoneNumber: optionalPhoneNumber,
  gender: z.enum(CUSTOMER_GENDER_VALUES).optional(),
  birthDate: optionalIsoDate,
  avatarUrl: optionalUrl,
  avatarStorageKey: optionalTrimmedString(500),
});

export const updateCustomerStatusSchema = z.object({
  status: z.enum(CUSTOMER_STATUS_VALUES, {
    required_error: 'Vui lòng chọn trạng thái.',
  }),
});

export type UpdateCustomerFormValues = z.infer<typeof updateCustomerSchema>;
export type UpdateCustomerStatusFormValues = z.infer<typeof updateCustomerStatusSchema>;
