import { z } from 'zod';

export const voidInvoiceSchema = z.object({
  note: z.string().trim().min(1, 'Nhập lý do vô hiệu hóa').max(500, 'Tối đa 500 ký tự'),
});

export type VoidInvoiceFormValues = z.infer<typeof voidInvoiceSchema>;
