import type { UpdateVoucherRequest, Voucher } from '../types/voucher.types';
import type { VoucherFormValues } from '../schemas/voucherSchema';
import { fromVoucherTimestamp, toVoucherTimestamp } from './voucherModel';

export function voucherFormDefaults(voucher?: Voucher): VoucherFormValues {
  const start = voucher ? fromVoucherTimestamp(voucher.startDate) : { day: '', time: '' };
  const end = voucher ? fromVoucherTimestamp(voucher.endDate) : { day: '', time: '' };
  return {
    code: voucher?.code ?? '', promotionId: voucher?.promotionId ?? '',
    usageLimit: voucher?.usageLimit ?? undefined, usageLimitPerUser: voucher?.usageLimitPerUser ?? undefined,
    startDay: start.day, startTime: start.time, endDay: end.day, endTime: end.time, active: voucher?.active ?? true,
  };
}

function unchangedDate(day: string, time: string, currentDay: string, currentTime: string) {
  return day.trim() === currentDay && time.trim() === currentTime;
}

export function voucherWindow(values: Pick<VoucherFormValues, 'startDay' | 'startTime' | 'endDay' | 'endTime'>, voucher?: Voucher) {
  const current = voucherFormDefaults(voucher);
  const start = voucher && unchangedDate(values.startDay, values.startTime, current.startDay, current.startTime)
    ? voucher.startDate : toVoucherTimestamp(values.startDay, values.startTime);
  const end = voucher && unchangedDate(values.endDay, values.endTime, current.endDay, current.endTime)
    ? voucher.endDate : toVoucherTimestamp(values.endDay, values.endTime);
  return [start, end] as const;
}

export function voucherPatch(values: VoucherFormValues, voucher: Voucher, startDate: string, endDate: string) {
  const current = voucherFormDefaults(voucher);
  const patch: Omit<UpdateVoucherRequest, 'writeVersion'> = {};
  if (startDate !== voucher.startDate) patch.startDate = startDate;
  if (endDate !== voucher.endDate) patch.endDate = endDate;
  if (values.usageLimit !== undefined && current.usageLimit !== values.usageLimit) patch.usageLimit = values.usageLimit;
  if (values.usageLimitPerUser !== undefined && current.usageLimitPerUser !== values.usageLimitPerUser) patch.usageLimitPerUser = values.usageLimitPerUser;
  if (values.active !== current.active) patch.active = values.active;
  return patch;
}
