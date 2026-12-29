import { useState } from 'react';
import { Link } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { Package } from 'lucide-react';
import { formatMoney } from '@/shared/utils/formatMoney';
import { cn } from '@/shared/utils/cn';
import type { OrderItem } from '../types/order.types';
import { getOrderItemImage } from '../utils/orderItemImage';

interface OrderItemsTableProps {
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  total: number;
  voucherCode: string | null;
  canReadProducts?: boolean;
  canReadInventory?: boolean;
}

export function OrderItemsTable({
  items,
  subtotal,
  discountAmount,
  shippingFee,
  total,
  voucherCode,
  canReadProducts = false,
  canReadInventory = false,
}: OrderItemsTableProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <p className="text-sm font-semibold text-gray-900">
          Sản phẩm trong đơn ({items.length})
        </p>
      </div>

      <div className="divide-y divide-gray-100">
        {items.map((item) => (
          <div key={item.id} className="flex min-w-0 flex-wrap items-start gap-3 px-4 py-3 sm:flex-nowrap">
            <OrderItemThumbnail item={item} />

            {/* Info */}
            <div className="min-w-0 flex-1 basis-36 [overflow-wrap:anywhere]">
              <p className="text-sm font-medium text-gray-900">{item.productName}</p>
              <p className="text-xs text-gray-500">
                {item.variantName}
                {' · '}
                <span className="font-mono">{item.sku}</span>
              </p>
              <p className="mt-0.5 text-xs text-gray-600">
                {formatMoney(item.unitPrice)} × {item.quantity}
                {item.discountAmount > 0 && (
                  <span className="ml-1 text-success-600">
                    (−{formatMoney(item.discountAmount)})
                  </span>
                )}
              </p>
              {(canReadProducts && item.productId) || (canReadInventory && item.variantId) ? (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {canReadProducts && item.productId && <Link className="text-xs text-primary-700 underline"
                    to={routes.products.detail(item.productId)}>Sản phẩm hiện tại</Link>}
                  {canReadInventory && item.variantId && <Link className="text-xs text-primary-700 underline"
                    to={`${routes.inventory.stock}?${new URLSearchParams({ 'stock.variantId': item.variantId }).toString()}`}>Tồn kho theo mã sản phẩm (SKU)</Link>}
                </div>
              ) : null}
            </div>

            {/* Total */}
            <p className="ml-auto whitespace-nowrap text-right text-sm font-semibold text-gray-900 tabular-nums">
              {formatMoney(item.lineTotal)}
            </p>
          </div>
        ))}
      </div>

      {/* Price breakdown */}
      <div className="border-t border-gray-200 bg-gray-50 px-4 py-3 space-y-1.5">
        <PriceLine label="Tiền hàng" value={subtotal} />
        {discountAmount > 0 && (
          <PriceLine
            label={voucherCode ? `Giảm giá (${voucherCode})` : 'Giảm giá'}
            value={-discountAmount}
            valueClass="text-success-700"
          />
        )}
        <PriceLine label="Phí vận chuyển" value={shippingFee} />
        <div className="pt-2.5 border-t border-gray-200">
          <PriceLine label="Tổng theo đơn" value={total} labelClass="font-semibold text-gray-900 text-sm" valueClass="font-bold text-gray-900 text-lg" />
        </div>
      </div>
    </div>
  );
}

function OrderItemThumbnail({ item }: { item: OrderItem }) {
  const [failed, setFailed] = useState(false);
  const imageUrl = failed ? null : getOrderItemImage(item);

  return (
    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={item.variantName || item.productName}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Package className="h-5 w-5 text-gray-300" />
        </div>
      )}
    </div>
  );
}

function PriceLine({
  label,
  value,
  labelClass,
  valueClass,
}: {
  label: string;
  value: number;
  labelClass?: string;
  valueClass?: string;
}) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3">
      <span className={cn('min-w-0 text-sm text-gray-500 [overflow-wrap:anywhere]', labelClass)}>{label}</span>
      <span className={cn('text-sm font-medium text-gray-800 tabular-nums whitespace-nowrap', valueClass)}>
        {value < 0 ? `−${formatMoney(Math.abs(value))}` : formatMoney(value)}
      </span>
    </div>
  );
}
