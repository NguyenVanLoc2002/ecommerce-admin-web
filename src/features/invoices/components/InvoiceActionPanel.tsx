import { PencilLine } from 'lucide-react';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { Button } from '@/shared/components/ui/Button';
import { invoiceStatusLabels } from './invoiceDisplay';
import type { InvoiceStatus } from '../types/invoice.types';

interface InvoiceActionPanelProps {
  status: InvoiceStatus;
  canVoid: boolean;
  isUpdatingStatus: boolean;
  onUpdateStatus: () => void;
}

export function InvoiceActionPanel({
  status,
  canVoid,
  isUpdatingStatus,
  onUpdateStatus,
}: InvoiceActionPanelProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="text-sm text-gray-500">Trạng thái hóa đơn</span>
        <StatusBadge type="invoice" status={status} label={invoiceStatusLabels[status]} />
      </div>

      {canVoid && status === 'ISSUED' ? (
        <Button
          size="sm"
          leftIcon={<PencilLine className="h-4 w-4" />}
          isLoading={isUpdatingStatus}
          onClick={onUpdateStatus}
        >
          Vô hiệu hóa
        </Button>
      ) : null}
    </div>
  );
}
