import { z } from 'zod';

const PHONE_REGEX = /^(0|\+84)[3-9][0-9]{8}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,64}$/;

export const ASSIGNABLE_ROLE_VALUES = ['STAFF', 'ADMIN', 'SUPER_ADMIN'] as const;
export const USER_FILTER_ROLE_VALUES = ASSIGNABLE_ROLE_VALUES;
export const USER_STATUS_VALUES = ['ACTIVE', 'INACTIVE', 'LOCKED'] as const;

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .max(max, `Tối đa ${max} ký tự`)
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
    message: 'Nhập số điện thoại dạng 0xxxxxxxxx hoặc +84xxxxxxxxx.',
  });

export const createUserSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Nhập email.')
    .email('Nhập email hợp lệ.')
    .max(255, 'Email tối đa 255 ký tự.'),
  password: z
    .string()
    .min(8, 'Mật khẩu cần ít nhất 8 ký tự.')
    .max(64, 'Mật khẩu tối đa 64 ký tự.')
    .regex(
      PASSWORD_REGEX,
      'Mật khẩu cần ít nhất một chữ thường, một chữ hoa và một chữ số.',
    ),
  firstName: z
    .string()
    .trim()
    .min(1, 'Nhập tên.')
    .max(100, 'Tên tối đa 100 ký tự.'),
  lastName: optionalTrimmedString(100),
  phoneNumber: optionalPhoneNumber,
  roles: z.array(z.enum(ASSIGNABLE_ROLE_VALUES)).min(1, 'Chọn ít nhất một vai trò.'),
});

export const updateUserSchema = createUserSchema.pick({
  firstName: true,
  lastName: true,
  phoneNumber: true,
});

export type CreateUserFormValues = z.infer<typeof createUserSchema>;
export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;
