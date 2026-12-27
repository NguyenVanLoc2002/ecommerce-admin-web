import { z } from '@/shared/lib/zod';

const optionalSecret = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null);

const optionalText = (max: number) =>
  z
    .string()
    .max(max, `Tối đa ${max} ký tự`)
    .nullish()
    .transform((value) => value?.trim() || null);

const optionalUrl = z
  .string()
  .max(500, 'Tối đa 500 ký tự')
  .nullish()
  .transform((value) => value?.trim() || null)
  .refine((value) => {
    if (!value) {
      return true;
    }

    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  }, 'Nhập địa chỉ máy chủ hợp lệ');

export const ahamoveIntegrationSchema = z
  .object({
    apiKey: optionalSecret,
    secretKey: optionalSecret,
    webhookSecret: optionalSecret,
    baseUrl: optionalUrl,
    enabled: z.boolean(),
    phone: optionalText(50),
    brandName: optionalText(200),
    pickupWarehouseId: z.string().uuid('Chọn kho lấy hàng hợp lệ').nullish().transform((value) => value ?? null),
    defaultServiceCode: optionalText(100),
    defaultPaymentMethod: optionalText(50),
  })
  .superRefine((value, ctx) => {
    if (value.enabled && !value.baseUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['baseUrl'],
        message: 'Nhập địa chỉ máy chủ khi bật cấu hình',
      });
    }

    if (value.enabled && !value.defaultServiceCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['defaultServiceCode'],
        message: 'Nhập mã dịch vụ mặc định khi bật cấu hình',
      });
    }
  });

export type AhamoveIntegrationFormValues = z.infer<typeof ahamoveIntegrationSchema>;
