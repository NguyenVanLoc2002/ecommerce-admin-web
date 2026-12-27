import { useId, useState } from 'react';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import type { OrderPaymentStatus, OrderStatus, PaymentMethod } from '@/shared/types/enums';
import type { OrderListParams } from '../types/order.types';
import { ORDER_FILTER_OPTIONS, ORDER_METHOD_FILTER_OPTIONS, ORDER_PAYMENT_FILTER_OPTIONS, ORDER_SHIPMENT_FILTER_OPTIONS } from '../utils/orderPresentation';

const ALL = { value: '', label: 'Tất cả' };

interface OrderFiltersDrawerProps {
  open: boolean;
  onClose: () => void;
  filters: OrderListParams;
  onApply: (updates: Partial<OrderListParams>) => void;
  onReset: () => void;
}

export function OrderFiltersDrawer({ open, onClose, filters, onApply, onReset }: OrderFiltersDrawerProps) {
  const id = useId();
  const [local, setLocal] = useState<Partial<OrderListParams>>({});
  const merged = { ...filters, ...local };
  const reversedDates = Boolean(merged.createdFrom && merged.createdTo && merged.createdFrom > merged.createdTo);
  const close = () => { setLocal({}); onClose(); };
  const set = (updates: Partial<OrderListParams>) => setLocal((prev) => ({ ...prev, ...updates }));

  return <Drawer
    open={open}
    onClose={close}
    title="Lọc đơn hàng"
    size="md"
    className="sm:w-[430px]"
    footer={<>
      <Button variant="secondary" type="button" size="sm" onClick={close}>Quay lại</Button>
      <Button type="submit" size="sm" form={id} disabled={reversedDates}>Áp dụng</Button>
    </>}
  >
    <form id={id} onSubmit={(event) => { event.preventDefault(); if (!reversedDates) { onApply(local); close(); } }} className="space-y-4">
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[410px]:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
          Trạng thái đơn
          <Select options={[ALL, ...ORDER_FILTER_OPTIONS]} value={merged.status ?? ''}
            onChange={(event) => set({ status: (event.target.value as OrderStatus) || undefined })} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
          Trạng thái thanh toán
          <Select options={[ALL, ...ORDER_PAYMENT_FILTER_OPTIONS]} value={merged.paymentStatus ?? ''}
            onChange={(event) => set({ paymentStatus: (event.target.value as OrderPaymentStatus) || undefined })} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
          Trạng thái vận đơn
          <Select options={[ALL, ...ORDER_SHIPMENT_FILTER_OPTIONS]} value={merged.shipmentStatus ?? ''}
            onChange={(event) => set({ shipmentStatus: event.target.value || undefined })} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
          Phương thức
          <Select options={[ALL, ...ORDER_METHOD_FILTER_OPTIONS]} value={merged.paymentMethod ?? ''}
            onChange={(event) => set({ paymentMethod: (event.target.value as PaymentMethod) || undefined })} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
          Tạo từ ngày
          <input type="datetime-local" value={merged.createdFrom ?? ''}
            onChange={(event) => set({ createdFrom: event.target.value || undefined })}
            className="min-w-0 w-full rounded-lg border border-line px-2 py-2 text-sm" />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-gray-700">
          Tạo đến ngày
          <input type="datetime-local" value={merged.createdTo ?? ''}
            onChange={(event) => set({ createdTo: event.target.value || undefined })}
            className="min-w-0 w-full rounded-lg border border-line px-2 py-2 text-sm" />
        </label>
      </div>
      <p className="text-xs text-gray-600">Thời gian lọc theo múi giờ của thiết bị.</p>
      {reversedDates && <p role="alert" className="text-sm text-danger-700">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>}
      <div className="text-center">
        <Button variant="ghost" size="sm" type="button" onClick={() => { onReset(); close(); }}>Đặt lại bộ lọc</Button>
      </div>
    </form>
  </Drawer>;
}
