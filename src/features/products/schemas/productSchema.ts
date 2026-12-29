import { z } from 'zod';
import { RETURN_POLICIES } from '@/shared/types/returnPolicy';
import { ProductStatus } from '@/shared/types/enums';

export const productSchema = z.object({
  returnPolicy: z.union([z.enum(RETURN_POLICIES), z.literal('')]).optional(),
  name: z.string().min(1, 'Vui lòng nhập tên').max(255, 'Tên không được quá 255 ký tự'),
  slug: z
    .string()
    .min(1, 'Vui lòng nhập đường dẫn định danh')
    .max(255)
    .regex(/^[a-z0-9-]+$/, 'Đường dẫn định danh chỉ gồm chữ thường, số và dấu gạch ngang'),
  brandId: z.string().nullable().optional(),
  categoryIds: z.array(z.string()).default([]),
  shortDescription: z
    .string()
    .max(300, 'Mô tả ngắn không được quá 300 ký tự')
    .default(''),
  description: z.string().default(''),
  status: z.nativeEnum(ProductStatus),
  featured: z.boolean().default(false),
});

export type ProductFormValues = z.infer<typeof productSchema>;
