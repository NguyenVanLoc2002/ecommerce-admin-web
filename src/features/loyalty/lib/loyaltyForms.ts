import { z } from 'zod';
import { fromVietnamInput, idPattern, validInteger } from './loyaltyModel';

const name = z.string().trim().min(1, 'Nhập tên.').max(150, 'Tối đa 150 ký tự.');
const description = z.string().trim().max(1000, 'Tối đa 1.000 ký tự.');
const vnDate = z.string().refine((s) => Boolean(fromVietnamInput(s)), 'Nhập thời gian hợp lệ.');

export const provinceCodes = (s: string) => [...new Set(s.trim().split(/[\s,]+/).filter(Boolean))].sort();

export const programSchema = z.object({
  name,
  description,
  startsAt: vnDate,
  endsAt: vnDate,
  provinceCodes: z.string().refine((s) => {
    const codes = provinceCodes(s);
    return codes.length > 0 && codes.length <= 100 && codes.every((code) => /^\d{2}$/.test(code));
  }, 'Nhập ít nhất một mã tỉnh gồm hai chữ số, ngăn cách bằng dấu phẩy.'),
}).refine((v) => {
  const start = fromVietnamInput(v.startsAt);
  const end = fromVietnamInput(v.endsAt);
  return !start || !end || start < end;
}, { path: ['endsAt'], message: 'Thời gian kết thúc phải sau thời gian bắt đầu.' });

export function safeImageUrl(value?: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

const integer = (minimum: number) => z.string().refine((value) => validInteger(value, minimum), `Nhập số nguyên từ ${minimum} trở lên.`);

export const rewardSchema = z.object({
  programId: z.string().regex(idPattern, 'Chọn chương trình.'),
  name,
  description,
  imageUrl: z.string().trim().max(500, 'Tối đa 500 ký tự.').refine((s) => !s || Boolean(safeImageUrl(s)), 'Nhập URL ảnh HTTP(S) hợp lệ.'),
  points: integer(1),
  availableStock: integer(0),
  customerLimit: integer(1),
});

export const actionSchema = z.object({
  reason: z.string().trim().min(1, 'Nhập lý do.').max(500, 'Tối đa 500 ký tự.'),
  documentRef: z.string().trim().min(1, 'Nhập mã chứng từ.').max(100, 'Tối đa 100 ký tự.'),
  receivedAt: z.string(),
  restockConfirmed: z.boolean(),
});
