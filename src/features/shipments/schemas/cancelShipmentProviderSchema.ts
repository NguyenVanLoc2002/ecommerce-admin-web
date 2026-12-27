import { z } from '@/shared/lib/zod';

export const cancelShipmentProviderSchema = z.object({
  reason: z.string().trim().min(1, 'Nhập lý do hủy').max(500, 'Lý do không được vượt quá 500 ký tự'),
});

export type CancelShipmentProviderFormValues = z.infer<typeof cancelShipmentProviderSchema>;
