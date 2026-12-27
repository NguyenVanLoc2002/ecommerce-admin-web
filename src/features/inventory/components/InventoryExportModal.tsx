import { useCallback, useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { useAuthStore } from '@/shared/stores/authStore';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useInventoryExport } from '../hooks/useInventoryExport';
import type { InventoryExportFilter, InventoryExportRequest } from '../types/inventoryExcel.types';
import {
  getInventoryExcelActor,
  isInventoryExcelForbidden,
  saveInventoryWorkbook,
} from '../utils/inventoryExcel';

interface InventoryExportModalProps {
  filter: InventoryExportFilter;
  selectedIds: string[];
  onClose: () => void;
  onForbidden: () => void;
}

export function InventoryExportModal({
  filter,
  selectedIds,
  onClose,
  onForbidden,
}: InventoryExportModalProps) {
  const hasFilters = Object.keys(filter).length > 0;
  const [mode, setMode] = useState<'ALL' | 'FILTERED' | 'SELECTED'>(
    selectedIds.length ? 'SELECTED' : hasFilters ? 'FILTERED' : 'ALL',
  );
  const [forbidden, setForbidden] = useState(false);
  const inFlight = useRef(false);
  const download = useInventoryExport();
  const close = useCallback(() => {
    if (!inFlight.current) onClose();
  }, [onClose]);

  const downloadWorkbook = async (request: InventoryExportRequest) => {
    if (inFlight.current || forbidden) return;
    const actor = getInventoryExcelActor(useAuthStore.getState().user);
    inFlight.current = true;
    try {
      const workbook = await download.mutateAsync(request);
      if (actor === getInventoryExcelActor(useAuthStore.getState().user)) {
        saveInventoryWorkbook(workbook);
      }
    } catch (error) {
      if (isInventoryExcelForbidden(error)) {
        setForbidden(true);
        onForbidden();
        toast.error('Bạn không còn quyền xuất tồn kho.');
      }
    } finally {
      inFlight.current = false;
    }
  };

  const submitExport = () => {
    if (mode === 'FILTERED') return downloadWorkbook({ mode, filter });
    if (mode === 'SELECTED') return downloadWorkbook({ mode, inventoryIds: selectedIds });
    return downloadWorkbook({ mode });
  };

  const exportError = download.error;
  const tooManySelected = mode === 'SELECTED' && selectedIds.length > 10_000;
  const limitExceeded =
    exportError instanceof AppError && exportError.code === 'INVENTORY_EXPORT_LIMIT_EXCEEDED';
  const selectedUnavailable =
    exportError instanceof AppError && exportError.code === 'INVENTORY_NOT_FOUND';

  return (
    <Modal
      open
      onClose={close}
      title="Xuất workbook tồn kho"
      description="Tải tệp mẫu hoặc chọn dữ liệu tồn kho để kiểm kê. Kết quả lấy từ hệ thống, không giới hạn ở trang đang xem."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            disabled={download.isPending || forbidden}
            onClick={() => void downloadWorkbook({ mode: 'TEMPLATE' })}
          >
            Tải tệp mẫu
          </Button>
          <Button
            isLoading={download.isPending}
            disabled={
              download.isPending ||
              forbidden ||
              tooManySelected ||
              (mode === 'SELECTED' && !selectedIds.length) ||
              (mode === 'FILTERED' && !hasFilters)
            }
            onClick={() => void submitExport()}
          >
            Xuất XLSX
          </Button>
        </div>
      }
    >
      <fieldset className="space-y-3 text-sm" disabled={download.isPending || forbidden}>
        <legend className="mb-3 font-medium text-gray-900">Phạm vi xuất</legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="inventory-export"
            checked={mode === 'ALL'}
            onChange={() => setMode('ALL')}
          />
          Toàn bộ tồn kho
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="inventory-export"
            disabled={!hasFilters}
            checked={mode === 'FILTERED'}
            onChange={() => setMode('FILTERED')}
          />
          Mọi dòng khớp bộ lọc
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="inventory-export"
            disabled={!selectedIds.length}
            checked={mode === 'SELECTED'}
            onChange={() => setMode('SELECTED')}
          />
          Các dòng đã chọn ({selectedIds.length.toLocaleString('vi-VN')})
        </label>
      </fieldset>
      <p className="mt-3 text-sm text-gray-600">
        Tối đa 10.000 dòng mỗi tệp. Bộ lọc kho chọn những dòng thuộc kho đó;
        hệ thống kiểm tra quyền xuất trước khi tạo tệp.
      </p>
      {download.isPending && (
        <p role="status" className="mt-4 text-sm">
          Đang tạo tệp…
        </p>
      )}
      {download.data && (
        <p role="status" className="mt-4 text-sm text-gray-700">
          Đã tải {download.data.filename}.{' '}
          {download.data.rowCount?.toLocaleString('vi-VN') ?? 'Không rõ'} dòng ·{' '}
          {download.data.warehouseCount?.toLocaleString('vi-VN') ?? 'Không rõ'} kho.
        </p>
      )}
      {(exportError || tooManySelected) && (
        <p role="alert" className="mt-4 text-sm text-danger-700">
          {forbidden
            ? 'Bạn không còn quyền xuất tồn kho.'
            : limitExceeded || tooManySelected
              ? 'Giới hạn xuất 10.000 dòng. Hãy thu hẹp bộ lọc hoặc chọn ít dòng hơn.'
              : selectedUnavailable
                ? 'Có dòng tồn kho đã chọn không còn khả dụng. Hãy bỏ chọn và chọn lại.'
                : 'Không thể tải tệp. Vui lòng thử lại.'}
        </p>
      )}
    </Modal>
  );
}
