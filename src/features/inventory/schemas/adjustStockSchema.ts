import { z } from 'zod';

const stockFields = z
  .object({
    warehouseId: z.string().min(1, 'Chọn kho.'),
    variantId: z.string().min(1, 'Chọn biến thể.'),
    quantity: z.coerce.number({ invalid_type_error: 'Nhập số lượng hợp lệ.' })
      .int('Số lượng phải là số nguyên.')
      .min(-2147483648, 'Số lượng vượt giới hạn cho phép.')
      .max(2147483647, 'Số lượng vượt giới hạn cho phép.'),
    movementType: z.enum(['ADJUST', 'EXPORT', 'RETURN', 'IMPORT']),
    note: z.string().trim().max(500, 'Lý do tối đa 500 ký tự.').default(''),
  });

export const stockOperationSchema = stockFields.superRefine(({ movementType, quantity }, ctx) => {
    const message =
      movementType === 'ADJUST'
        ? quantity === 0
          ? 'Nhập số nguyên khác 0.'
          : undefined
        : quantity < 1
          ? 'Nhập số nguyên dương.'
          : undefined;
    if (message) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['quantity'], message });
    }
  });

export const adjustStockSchema = stockFields
  .extend({ movementType: z.enum(['ADJUST', 'EXPORT', 'RETURN']) })
  .superRefine((values, ctx) => {
    const result = stockOperationSchema.safeParse(values);
    if (!result.success) result.error.issues.forEach((issue) => ctx.addIssue(issue));
  });

export type StockOperationValues = z.infer<typeof stockOperationSchema>;
