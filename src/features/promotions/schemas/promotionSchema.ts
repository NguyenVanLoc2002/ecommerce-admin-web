import { z } from 'zod';

const decimal = (min: number) => z.number({ required_error: 'Nhập giá trị.', invalid_type_error: 'Nhập số hợp lệ.' }).finite()
  .min(min, min === 0 ? 'Giá trị không được âm.' : 'Nhập giá trị từ 0,01.')
  .max(Number.MAX_SAFE_INTEGER, 'Giá trị vượt giới hạn nhập an toàn.')
  .refine((value) => /^\d+(?:\.\d{1,2})?$/.test(String(value)), 'Tối đa 2 chữ số thập phân.');
const fromInput = (value: unknown) => value === '' || value == null ? undefined : Number(value);
const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?$/, 'Nhập ngày và giờ hợp lệ.');

export const promotionSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên khuyến mãi.').max(200, 'Tên tối đa 200 ký tự.'),
  description: z.string().trim().max(2000, 'Mô tả tối đa 2.000 ký tự.').optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.preprocess(fromInput, decimal(0.01)),
  maxDiscountAmount: z.preprocess(fromInput, decimal(0.01).optional()),
  minimumOrderAmount: z.preprocess(fromInput, decimal(0).optional()),
  scope: z.enum(['ORDER', 'PRODUCT', 'CATEGORY', 'BRAND', 'SHIPPING']),
  startDate: dateTime,
  endDate: dateTime,
  usageLimit: z.preprocess(fromInput, z.number({ invalid_type_error: 'Nhập số nguyên.' }).int('Nhập số nguyên.')
    .min(1, 'Giới hạn từ 1 lượt.').max(2147483647, 'Giới hạn tối đa 2.147.483.647 lượt.').optional()),
  active: z.boolean().optional(),
}).superRefine((data, ctx) => {
  if (Date.parse(`${data.endDate}Z`) <= Date.parse(`${data.startDate}Z`)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'Kết thúc phải sau thời điểm bắt đầu.' });
  }
  if (data.discountType === 'PERCENTAGE' && data.discountValue > 100) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['discountValue'], message: 'Mức giảm không vượt quá 100%.' });
  }
});

export type PromotionFormValues = z.infer<typeof promotionSchema>;
