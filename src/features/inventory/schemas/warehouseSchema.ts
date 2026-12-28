import { z } from 'zod';

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be at most ${max} characters`).optional().default('');

const optionalCoordinate = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || !Number.isNaN(Number(value)), `${label} must be a number`)
    .refine((value) => value === '' || (Number(value) >= min && Number(value) <= max), `${label} must be between ${min} and ${max}`)
    .default('');

export const warehouseSchema = z.object({
  name: z.string().min(1, 'Vui lòng nhập tên kho.').max(100),
  code: z.string().min(1, 'Vui lòng nhập mã kho.').max(50).regex(/^[A-Za-z0-9_-]+$/, 'Mã kho chỉ được chứa chữ cái, chữ số, dấu gạch dưới và dấu gạch ngang.'),
  location: optionalText(255, 'Location'),
  pickupAddress: optionalText(500, 'Địa chỉ lấy hàng'),
  pickupShortAddress: optionalText(255, 'Địa chỉ lấy hàng rút gọn'),
  pickupContactName: optionalText(200, 'Tên người liên hệ lấy hàng'),
  pickupContactPhone: optionalText(50, 'Số điện thoại lấy hàng'),
  pickupLat: optionalCoordinate('Vĩ độ lấy hàng', -90, 90),
  pickupLng: optionalCoordinate('Kinh độ lấy hàng', -180, 180),
  pickupCoordinatesVerified: z.boolean().default(false),
  status: z.enum(['ACTIVE', 'INACTIVE']),
}).superRefine(({ pickupLat, pickupLng }, context) => {
  if (Boolean(pickupLat) !== Boolean(pickupLng)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: [pickupLat ? 'pickupLng' : 'pickupLat'],
      message: 'Vui lòng nhập đủ vĩ độ và kinh độ hoặc xóa vị trí đã ghim.',
    });
  }
});

export type WarehouseFormValues = z.infer<typeof warehouseSchema>;
