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
        toast.error('You no longer have permission to export inventory.');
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
      title="Inventory Excel export"
      description="Download a blank count template or export stock records to XLSX."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            disabled={download.isPending || forbidden}
            onClick={() => void downloadWorkbook({ mode: 'TEMPLATE' })}
          >
            Download template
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
            Export XLSX
          </Button>
        </div>
      }
    >
      <fieldset className="space-y-3 text-sm" disabled={download.isPending || forbidden}>
        <legend className="mb-3 font-medium text-gray-900">Stock records to export</legend>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="inventory-export"
            checked={mode === 'ALL'}
            onChange={() => setMode('ALL')}
          />
          All stock across warehouses
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="inventory-export"
            disabled={!hasFilters}
            checked={mode === 'FILTERED'}
            onChange={() => setMode('FILTERED')}
          />
          All matching rows across pages
        </label>
        <label className="flex items-center gap-2">
          <input
            type="radio"
            name="inventory-export"
            disabled={!selectedIds.length}
            checked={mode === 'SELECTED'}
            onChange={() => setMode('SELECTED')}
          />
          Selected rows ({selectedIds.length.toLocaleString()})
        </label>
      </fieldset>
      {download.isPending && (
        <p role="status" className="mt-4 text-sm">
          Preparing workbook…
        </p>
      )}
      {download.data && (
        <p role="status" className="mt-4 text-sm text-gray-700">
          Downloaded {download.data.filename}.{' '}
          {download.data.rowCount?.toLocaleString() ?? 'Unavailable'} rows ·{' '}
          {download.data.warehouseCount?.toLocaleString() ?? 'Unavailable'} warehouses.
        </p>
      )}
      {(exportError || tooManySelected) && (
        <p role="alert" className="mt-4 text-sm text-danger-700">
          {forbidden
            ? 'You no longer have permission to export inventory.'
            : limitExceeded || tooManySelected
              ? 'The export limit is 10,000 rows. Narrow the filters or select fewer rows.'
              : selectedUnavailable
                ? 'A selected stock record is no longer available. Clear your selection and select the current records.'
                : 'The workbook could not be downloaded. Try again.'}
        </p>
      )}
    </Modal>
  );
}
