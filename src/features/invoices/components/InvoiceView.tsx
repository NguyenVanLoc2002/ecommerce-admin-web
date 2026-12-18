import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { routes } from '@/constants/routes';
import { InvoiceActionPanel } from './InvoiceActionPanel';
import { LineItemsTable } from './LineItemsTable';
import { PricingSummary } from './PricingSummary';
import { VoidedWatermark } from './VoidedWatermark';
import { invoicePaymentLabels } from './invoiceDisplay';
import type { Invoice } from '../types/invoice.types';

interface InvoiceViewProps {
  invoice: Invoice;
  canVoid: boolean;
  canReadOrder: boolean;
  isUpdatingStatus: boolean;
  onUpdateStatus: () => void;
  taxDocuments?: ReactNode;
}

const methods: Partial<Record<NonNullable<Invoice['paymentMethod']>, string>> = {
  COD: 'Thu hộ (COD)',
  ONLINE: 'Trực tuyến',
  EXCHANGE: 'Đổi hàng',
};

export function InvoiceView({
  invoice, canVoid, canReadOrder, isUpdatingStatus, onUpdateStatus, taxDocuments,
}: InvoiceViewProps) {
  const billingAddress = [
    invoice.billingStreet, invoice.billingWard, invoice.billingDistrict, invoice.billingCity, invoice.billingPostalCode,
  ].filter(Boolean).join(', ');

  return (
    <div className="space-y-4">
      <InvoiceActionPanel
        status={invoice.status}
        canVoid={canVoid}
        isUpdatingStatus={isUpdatingStatus}
        onUpdateStatus={onUpdateStatus}
      />

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="relative min-w-0 space-y-4 overflow-hidden">
          {invoice.status === 'VOIDED' && <VoidedWatermark />}
          <LineItemsTable items={invoice.lineItems} />
          {taxDocuments}
          {invoice.notes && (
            <section className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="text-sm font-semibold">Ghi chú hóa đơn</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700">{invoice.notes}</p>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">Hồ sơ hóa đơn</h2>
            <dl className="space-y-2">
              <InfoRow label="Mã hóa đơn" value={<span className="font-mono">{invoice.invoiceCode}</span>} />
              <InfoRow label="Đơn hàng" value={canReadOrder ? (
                <Link to={routes.orders.detail(invoice.orderId)} className="font-mono text-primary-700 hover:underline">#{invoice.orderCode}</Link>
              ) : <span className="font-mono">#{invoice.orderCode}</span>} />
              <InfoRow label="Người mua" value={invoice.customerName || '—'} />
              <InfoRow label="Email" value={invoice.customerEmail ?? '—'} />
              <InfoRow label="Điện thoại" value={invoice.customerPhone ?? '—'} />
              <InfoRow label="Địa chỉ" value={billingAddress || '—'} />
              <InfoRow label="Phát hành" value={formatDateTime(invoice.issuedAt)} />
              <InfoRow label="Hạn thanh toán" value={formatDateTime(invoice.dueDate)} />
              <InfoRow label="Ngày tạo" value={formatDateTime(invoice.createdAt)} />
            </dl>
          </section>

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">Giá trị và thanh toán</h2>
            <PricingSummary subTotal={invoice.subTotal} discountAmount={invoice.discountAmount} shippingFee={invoice.shippingFee} totalAmount={invoice.totalAmount} />
            <dl className="mt-3 space-y-2">
              {invoice.voucherCode && <InfoRow label="Voucher" value={<span className="font-mono">{invoice.voucherCode}</span>} />}
              <InfoRow label="Phương thức" value={invoice.paymentMethod ? methods[invoice.paymentMethod] ?? invoice.paymentMethod : '—'} />
              <InfoRow label="Trạng thái thanh toán" value={invoice.paymentStatus ? (
                <StatusBadge type="order-payment" status={invoice.paymentStatus} label={invoicePaymentLabels[invoice.paymentStatus]} />
              ) : '—'} />
              <InfoRow label="Thanh toán lúc" value={formatDateTime(invoice.paidAt)} />
              <InfoRow label="Tổng hóa đơn" value={<span className="tabular-nums">{formatMoney(invoice.totalAmount)}</span>} />
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-2 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere] text-gray-700">{value}</dd>
    </div>
  );
}
