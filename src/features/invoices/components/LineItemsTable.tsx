import { Package } from 'lucide-react';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { InvoiceLineItem } from '../types/invoice.types';

interface LineItemsTableProps {
  items: InvoiceLineItem[];
}

export function LineItemsTable({ items }: LineItemsTableProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-4 py-3">
        <p className="text-sm font-semibold text-gray-900">Các dòng hóa đơn ({items.length})</p>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Package className="h-8 w-8 text-gray-300" />
          <p className="mt-2 text-sm text-gray-400">Hóa đơn chưa có dòng hàng</p>
        </div>
      ) : (
        <div className="max-w-full overflow-x-auto focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500" tabIndex={0} role="region" aria-label="Bảng các dòng hóa đơn">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500">Sản phẩm / SKU</th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500">
                  Đơn giá
                </th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500">
                  Giá áp dụng
                </th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500">Số lượng</th>
                <th className="px-4 py-2.5 text-right text-xs font-medium text-gray-500">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item, index) => (
                <tr
                  key={`${item.variantId}-${item.sku ?? 'item'}-${index}`}
                  className="hover:bg-gray-50"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-100 bg-gray-50">
                        <Package className="h-4 w-4 text-gray-300" />
                      </div>
                      <div className="min-w-0">
                        <p className="max-w-64 break-words font-medium text-gray-900">{item.productName}</p>
                        <p className="text-xs text-gray-500">
                          {item.variantName ?? '—'}
                          {item.sku && (
                            <>
                              {' - '}
                              <span className="break-all font-mono">{item.sku}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums text-gray-700">
                    {formatMoney(item.unitPrice)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums text-gray-700">
                    {formatMoney(item.effectivePrice)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums text-gray-700">
                    {item.quantity}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-semibold tabular-nums text-gray-900">
                    {formatMoney(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
