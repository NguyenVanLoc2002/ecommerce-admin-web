import { z } from 'zod';

const catalogId = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;

export const promotionRuleSchema = z.object({
  ruleType: z.enum(['MIN_ORDER_AMOUNT', 'SPECIFIC_PRODUCTS', 'SPECIFIC_CATEGORIES', 'SPECIFIC_BRANDS', 'FIRST_ORDER']),
  ruleValue: z.string().trim().min(1, 'Nhập giá trị điều kiện.').max(500, 'Giá trị tối đa 500 ký tự.'),
  description: z.string().trim().max(255, 'Mô tả tối đa 255 ký tự.').optional(),
}).superRefine(({ ruleType, ruleValue }, ctx) => {
  if (!ruleValue) return;
  const wrong = ruleType === 'FIRST_ORDER'
    ? ruleValue !== 'true'
    : ruleType === 'MIN_ORDER_AMOUNT'
      ? !/^\d+(?:\.\d{1,2})?$/.test(ruleValue) || !Number.isFinite(Number(ruleValue))
      : !ruleValue.split(',').every((id) => catalogId.test(id.trim()));
  if (wrong) ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path: ['ruleValue'],
    message: ruleType === 'MIN_ORDER_AMOUNT' ? 'Nhập số tiền không âm, tối đa 2 chữ số thập phân.'
      : ruleType === 'FIRST_ORDER' ? 'Điều kiện đơn đầu tiên phải được bật.'
        : 'Nhập UUID thật, ngăn cách bằng dấu phẩy.',
  });
});

export type PromotionRuleFormValues = z.infer<typeof promotionRuleSchema>;
