import type { BookingAttemptStatus } from '../types/shipment.types';
import type { ShipmentBookingNoticeMode } from '../utils/shipmentDisplay';

export function ShipmentBookingNotice({ status, mode }: {
  status: BookingAttemptStatus | null;
  mode: ShipmentBookingNoticeMode;
}) {
  if (status !== 'UNKNOWN' && status !== 'PENDING') return null;

  if (mode === 'history') return (
    <p className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
      Lịch sử đối soát: chưa có xác nhận kết quả đặt vận đơn. Đơn đã đóng; chỉ dùng thông tin này để đối chiếu.
    </p>
  );

  return (
    <p className="rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800" role="status">
      {status === 'PENDING' ? 'Đang chờ hãng xác nhận vận đơn.' : 'Chưa xác định được kết quả đặt vận đơn.'}{' '}
      {mode === 'cancellation-pending'
        ? 'Đang chờ xác minh hủy. Không đặt lại vận đơn.'
        : 'Không tạo vận đơn mới khi chưa đối soát với hãng.'}
    </p>
  );
}
