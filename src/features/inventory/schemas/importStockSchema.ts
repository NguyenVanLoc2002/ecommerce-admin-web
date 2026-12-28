import { z } from 'zod';

export const importStockSchema = z.object({
  warehouseId: z.string().min(1, 'Vui lòng chọn kho.'),
  variantId: z.string().min(1, 'Vui lòng chọn biến thể.'),
  quantity: z.coerce.number().int().min(1, 'Số lượng phải từ 1 trở lên.').max(2147483647),
  note: z.string().max(500).default(''),
});

export type ImportStockFormValues = z.infer<typeof importStockSchema>;
