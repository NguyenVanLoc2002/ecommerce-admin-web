const points = new Intl.NumberFormat('vi-VN');
const delta = new Intl.NumberFormat('vi-VN', { signDisplay: 'exceptZero' });
const time = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export const formatPoints = (value: number) => points.format(value);
export const formatDelta = (value: number) => delta.format(value);
export const formatMembershipTime = (value: string) => time.format(new Date(value));
