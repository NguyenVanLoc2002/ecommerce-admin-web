import { z } from 'zod';

export const adjustStockSchema = z
  .object({
    warehouseId: z.string().min(1, 'Select a warehouse'),
    variantId: z.string().min(1, 'Select a variant'),
    quantity: z.coerce.number().int().min(-2147483648).max(2147483647),
    movementType: z.enum(['ADJUST', 'EXPORT', 'RETURN']),
    note: z.string().max(500).default(''),
  })
  .superRefine(({ movementType, quantity }, ctx) => {
    const message =
      movementType === 'ADJUST'
        ? quantity === 0
          ? 'Enter a nonzero quantity.'
          : undefined
        : quantity < 1
          ? 'Enter a positive quantity.'
          : undefined;
    if (message) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['quantity'], message });
    }
  });

export type AdjustStockFormValues = z.infer<typeof adjustStockSchema>;
