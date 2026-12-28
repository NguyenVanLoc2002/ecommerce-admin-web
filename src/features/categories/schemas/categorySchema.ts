import { z } from 'zod';
import { RETURN_POLICIES } from '@/shared/types/returnPolicy';

const nullableTrimmedString = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, z.string().nullable());

const nullableInteger = z.preprocess((value) => {
  if (value == null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : Number(trimmed);
  }
  return value;
}, z
  .number({ invalid_type_error: 'Thứ tự hiển thị phải là số' })
  .int('Thứ tự hiển thị phải là số nguyên')
  .nullable());

export const categorySchema = z.object({
  returnPolicy: z.union([z.enum(RETURN_POLICIES), z.literal('')]).optional(),
  parentId: nullableTrimmedString.default(null),
  name: z.string().trim().min(1, 'Vui lòng nhập tên').max(100),
  slug: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập đường dẫn định danh')
    .max(255)
    .regex(/^[a-z0-9-]+$/, 'Chỉ dùng chữ thường, số và dấu gạch ngang'),
  description: z.string().trim().default(''),
  imageUrl: nullableTrimmedString.default(null),
  imageStorageKey: nullableTrimmedString.default(null),
  sortOrder: nullableInteger.default(null),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export type CategoryFormValues = z.infer<typeof categorySchema>;
