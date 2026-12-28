import { z } from 'zod';
import { ProductAttributeType } from '../types/productAttribute.types';

const attributeValueSchema = z.object({
  id: z.string().optional(),
  value: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập giá trị.')
    .max(100, 'Giá trị không được quá 100 ký tự.'),
  displayValue: z
    .string()
    .trim()
    .max(100, 'Giá trị hiển thị không được quá 100 ký tự.')
    .optional(),
});

export const productAttributeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập tên')
      .max(100, 'Tên không được quá 100 ký tự.'),
    code: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập mã thuộc tính.')
      .max(50, 'Mã thuộc tính không được quá 50 ký tự.'),
    type: z.nativeEnum(ProductAttributeType, {
      errorMap: () => ({ message: 'Vui lòng chọn loại thuộc tính.' }),
    }),
    values: z.array(attributeValueSchema).default([]),
  })
  .superRefine((data, ctx) => {
    const seen = new Map<string, number>();

    data.values.forEach((entry, index) => {
      const normalized = entry.value.trim().toUpperCase();
      if (!normalized) {
        return;
      }

      const duplicateIndex = seen.get(normalized);
      if (duplicateIndex !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Các giá trị không được trùng nhau.',
          path: ['values', index, 'value'],
        });
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Các giá trị không được trùng nhau.',
          path: ['values', duplicateIndex, 'value'],
        });
        return;
      }

      seen.set(normalized, index);
    });
  });

export type ProductAttributeFormValues = z.infer<typeof productAttributeSchema>;
