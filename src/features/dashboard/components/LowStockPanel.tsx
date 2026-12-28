import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { routes } from '@/constants/routes';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { useDashboardLowStock } from '../hooks/useDashboardLowStock';

export function LowStockPanel() {
  const { data, isLoading, isError, refetch } = useDashboardLowStock();

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-gray-900">Cảnh báo tồn kho thấp</h2>
          {!isLoading && !isError && (data?.items.length ?? 0) > 0 && (
            <span className="rounded-full bg-danger-50 px-2 py-0.5 text-xs font-medium tabular-nums text-danger-700">
              {data!.totalItems}
            </span>
          )}
        </div>
        <Link
          to={routes.inventory.stock}
          className="flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          Quản lý tồn kho
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {isLoading && (
        <div className="p-4">
          <SkeletonTable rows={4} />
        </div>
      )}

      {isError && (
        <ErrorCard
          message="Không tải được dữ liệu tồn kho thấp."
          onRetry={() => void refetch()}
          className="py-10"
        />
      )}

      {!isLoading && !isError && (
        <>
          {data?.items.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-400">
              Không có mặt hàng dưới ngưỡng tồn kho.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    <th className="px-5 py-2.5 text-left text-xs font-medium text-gray-500">
                      Biến thể
                    </th>
                    <th className="px-5 py-2.5 text-left text-xs font-medium text-gray-500">
                      SKU
                    </th>
                    <th className="px-5 py-2.5 text-left text-xs font-medium text-gray-500">
                      Kho
                    </th>
                    <th className="px-5 py-2.5 text-right text-xs font-medium text-gray-500">
                      Tồn thực tế
                    </th>
                    <th className="px-5 py-2.5 text-right text-xs font-medium text-gray-500">
                      Đã giữ chỗ
                    </th>
                    <th className="px-5 py-2.5 text-right text-xs font-medium text-gray-500">
                      Tồn khả dụng
                    </th>
                    <th className="px-5 py-2.5 text-right text-xs font-medium text-gray-500" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data?.items.map((item) => (
                    <tr key={`${item.variantId}-${item.warehouseId}`} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-gray-900">{item.variantName}</p>
                        <p className="text-xs text-gray-500">{item.productName}</p>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-gray-600">{item.sku}</td>
                      <td className="px-5 py-3 text-gray-600">{item.warehouseName}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-gray-700">
                        {item.onHand}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-gray-500">
                        {item.reserved}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span
                          className={cn(
                            'inline-block min-w-[2rem] rounded px-1.5 py-0.5 text-right text-xs font-semibold tabular-nums',
                            item.available <= 5
                              ? 'bg-danger-50 text-danger-700'
                              : 'bg-warning-50 text-warning-700',
                          )}
                        >
                          {item.available}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Link
                          to={routes.inventory.stock}
                          className="text-xs font-medium text-primary-600 hover:text-primary-700"
                        >
                          Nhập kho
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
