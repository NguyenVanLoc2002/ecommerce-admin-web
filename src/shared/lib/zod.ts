import { z } from 'zod';

export const zodString = z.string().trim();

export const zodRequiredString = (label = 'Trường này') =>
  z.string().trim().min(1, `${label} là bắt buộc.`);

export const zodSlug = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập đường dẫn định danh.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Đường dẫn định danh chỉ được chứa chữ thường, chữ số và dấu gạch ngang.');

export const zodPositiveInt = (label = 'Giá trị') =>
  z
    .number({ required_error: `${label} là bắt buộc.` })
    .int(`${label} phải là số nguyên.`)
    .positive(`${label} phải lớn hơn 0.`);

export const zodNonNegativeInt = (label = 'Giá trị') =>
  z
    .number({ required_error: `${label} là bắt buộc.` })
    .int(`${label} phải là số nguyên.`)
    .min(0, `${label} phải từ 0 trở lên.`);

export const zodPositiveDecimal = (label = 'Giá trị') =>
  z
    .number({ required_error: `${label} là bắt buộc.` })
    .positive(`${label} phải lớn hơn 0.`);

export const zodPercentage = z
  .number({ required_error: 'Vui lòng nhập tỷ lệ phần trăm.' })
  .min(0, 'Tỷ lệ phần trăm phải từ 0 đến 100.')
  .max(100, 'Tỷ lệ phần trăm phải từ 0 đến 100.');

export const zodDateString = z
  .string()
  .min(1, 'Vui lòng nhập ngày.')
  .refine((val) => !isNaN(Date.parse(val)), { message: 'Ngày không hợp lệ.' });

export const zodOptionalString = z.string().trim().optional().or(z.literal(''));

export const zodOptionalNumber = z.number().optional().nullable();

export { z };
