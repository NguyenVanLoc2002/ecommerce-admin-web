import { z } from '@/shared/lib/zod';
import {
  CARRIER_PROVIDER_TYPE_VALUES,
  CARRIER_STATUS_VALUES,
} from '../types/carrier.types';

const optionalText = (max: number) =>
  z
    .string()
    .max(max, `Tối đa ${max} ký tự`)
    .optional()
    .transform((value) => value?.trim() || null);

export const carrierSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã đối tác').max(50, 'Mã đối tác tối đa 50 ký tự'),
  name: z.string().trim().min(1, 'Nhập tên đối tác').max(200, 'Tên đối tác tối đa 200 ký tự'),
  providerType: z.enum(CARRIER_PROVIDER_TYPE_VALUES, {
    required_error: 'Chọn loại đối tác',
  }),
  status: z.enum(CARRIER_STATUS_VALUES, {
    required_error: 'Chọn trạng thái',
  }),
  logoUrl: optionalText(500),
  logoStorageKey: optionalText(500),
  description: optionalText(500),
});

export type CarrierFormValues = z.infer<typeof carrierSchema>;
