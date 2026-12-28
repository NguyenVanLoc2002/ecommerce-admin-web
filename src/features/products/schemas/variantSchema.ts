import { z } from 'zod';
import { VariantStatus } from '@/shared/types/enums';

const optionalNumber = (label: string, min: number) =>
  z.preprocess(
    (value) => (value === '' || value == null ? null : Number(value)),
    z
      .number({ invalid_type_error: `${label} phải là số.` })
      .min(min, `${label} phải từ ${min} trở lên.`)
      .nullable(),
  );

export const variantSchema = z
  .object({
    sku: z.string().trim().max(100, 'SKU không được quá 100 ký tự.').default(''),
    autoGenerateSku: z.boolean().default(true),
    barcode: z.string().trim().max(100, 'Mã vạch không được quá 100 ký tự.').default(''),
    autoGenerateBarcode: z.boolean().default(false),
    variantName: z
      .string()
      .trim()
      .max(255, 'Tên không được quá 255 ký tự'),
    autoGenerateVariantName: z.boolean().default(true),
    basePrice: z.preprocess(
      (value) => (value === '' || value == null ? undefined : Number(value)),
      z
        .number({ required_error: 'Vui lòng nhập giá gốc.', invalid_type_error: 'Vui lòng nhập giá gốc.' })
        .min(0, 'Giá gốc phải từ 0 trở lên.'),
    ),
    salePrice: optionalNumber('Giá bán', 0),
    compareAtPrice: optionalNumber('Giá so sánh', 0),
    weightGram: z.preprocess(
      (value) => (value === '' || value == null ? null : Number(value)),
      z
        .number({ invalid_type_error: 'Khối lượng phải là số.' })
        .positive('Khối lượng phải lớn hơn 0.')
        .nullable(),
    ),
    status: z.nativeEnum(VariantStatus, {
      errorMap: () => ({ message: 'Vui lòng chọn trạng thái.' }),
    }),
    attributeValueIds: z.array(z.string()).default([]),
  })
  .superRefine((data, ctx) => {
    if (!data.autoGenerateSku && !data.sku.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Vui lòng nhập SKU khi tắt chế độ tự tạo.',
        path: ['sku'],
      });
    }

    if (!data.autoGenerateVariantName && !data.variantName.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Vui lòng nhập tên biến thể khi tắt chế độ tự tạo.',
        path: ['variantName'],
      });
    }

    if (data.salePrice != null && data.salePrice > data.basePrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Giá bán phải nhỏ hơn hoặc bằng giá gốc.',
        path: ['salePrice'],
      });
    }

    if (data.compareAtPrice != null && data.compareAtPrice < data.basePrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Giá so sánh phải lớn hơn hoặc bằng giá gốc.',
        path: ['compareAtPrice'],
      });
    }
  });

export type VariantFormValues = z.infer<typeof variantSchema>;
