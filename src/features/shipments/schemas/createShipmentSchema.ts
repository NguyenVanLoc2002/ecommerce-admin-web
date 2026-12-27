import { z } from 'zod';

const optionalMoneyInput = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value?.trim() || null)
  .refine((value) => {
    if (value === null) {
      return true;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0;
  }, 'Số tiền phải lớn hơn hoặc bằng 0');

export const createShipmentSchema = z.object({
  orderId: z.string().min(1, 'Nhập ID đơn hàng'),
  carrierMode: z.enum(['orderSnapshot', 'configured', 'manual']),
  carrierId: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value?.trim() || null),
  carrier: z
    .string()
    .max(100, 'Tên hãng không được vượt quá 100 ký tự')
    .nullable()
    .optional()
    .transform((v) => v?.trim() || null),
  trackingNumber: z
    .string()
    .max(100, 'Mã theo dõi không được vượt quá 100 ký tự')
    .nullable()
    .optional()
    .transform((v) => v?.trim() || null),
  estimatedDeliveryDate: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v || null),
  shippingFee: optionalMoneyInput,
  estimatedCarrierCost: optionalMoneyInput,
  carrierCost: optionalMoneyInput,
  checkoutCarrierId: z.string().nullable().optional(),
  checkoutCarrierName: z.string().nullable().optional(),
  overrideReasonCode: z.enum([
    'CHECKOUT_CARRIER_UNAVAILABLE',
    'CUSTOMER_REQUEST',
    'SERVICE_ISSUE',
    'COST_CHANGE',
    'OTHER',
  ]).nullable().optional(),
  overrideNote: z.string().max(500, 'Chi tiết lý do không được vượt quá 500 ký tự')
    .nullable().optional().transform((v) => v?.trim() || null),
  notes: z
    .string()
    .max(500, 'Ghi chú không được vượt quá 500 ký tự')
    .nullable()
    .optional()
    .transform((v) => v?.trim() || null),
}).superRefine((values, ctx) => {
  if (values.carrierMode === 'configured' && !values.carrierId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Chọn hãng vận chuyển',
      path: ['carrierId'],
    });
  }

  if (values.carrierMode === 'manual' && !values.carrier) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Nhập tên hãng vận chuyển',
      path: ['carrier'],
    });
  }

  const hasCheckoutCarrier = Boolean(values.checkoutCarrierId || values.checkoutCarrierName?.trim());
  const requestedCarrierId = values.carrierMode === 'orderSnapshot'
    ? values.checkoutCarrierId
    : values.carrierMode === 'configured' ? values.carrierId : null;
  const isOverride = hasCheckoutCarrier && values.carrierMode !== 'orderSnapshot'
    && (values.carrierMode === 'configured'
      ? requestedCarrierId !== values.checkoutCarrierId
      : Boolean(values.checkoutCarrierId)
        || (values.carrier?.trim() !== values.checkoutCarrierName?.trim()));
  if (isOverride && !values.overrideReasonCode) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Chọn lý do đổi hãng vận chuyển đã lưu lúc đặt đơn',
      path: ['overrideReasonCode'],
    });
  }
  if (isOverride && values.overrideReasonCode === 'OTHER' && !values.overrideNote) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Nhập chi tiết lý do khi chọn Khác',
      path: ['overrideNote'],
    });
  }
});

export type CreateShipmentFormValues = z.infer<typeof createShipmentSchema>;
