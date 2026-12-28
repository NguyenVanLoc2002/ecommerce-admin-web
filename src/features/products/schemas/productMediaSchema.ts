import { z } from 'zod';

export const productMediaSchema = z.object({
  mediaUrl: z.string().trim().url('Vui lòng nhập đường dẫn hợp lệ.').max(500),
  mediaType: z.enum(['IMAGE', 'VIDEO']),
  sortOrder: z.coerce.number().int().min(0, 'Thứ tự hiển thị phải từ 0 trở lên.'),
  primary: z.boolean(),
  variantId: z.string(),
}).superRefine((values, context) => {
  if (values.primary && values.mediaType !== 'IMAGE') {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['primary'],
      message: 'Chỉ có thể chọn ảnh làm nội dung chính.',
    });
  }
});

export type ProductMediaFormValues = z.infer<typeof productMediaSchema>;
