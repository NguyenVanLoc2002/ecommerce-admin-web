import { Badge } from '@/shared/components/ui/Badge';

type ConnectionVariant = 'default' | 'success' | 'danger';

function normalizeStatus(status: string | null | undefined) {
  return status?.trim().toUpperCase() ?? '';
}

function getCarrierConnectionPresentation(status: string | null | undefined): {
  label: string;
  variant: ConnectionVariant;
} {
  switch (normalizeStatus(status)) {
    case 'CONNECTED':
      return { label: 'Đã kết nối', variant: 'success' };
    case 'FAILED':
      return { label: 'Thất bại', variant: 'danger' };
    case 'NOT_CONFIGURED':
      return { label: 'Chưa cấu hình', variant: 'default' };
    default:
      return { label: 'Chưa kiểm tra', variant: 'default' };
  }
}

interface CarrierConnectionBadgeProps {
  status: string | null | undefined;
}

export function CarrierConnectionBadge({ status }: CarrierConnectionBadgeProps) {
  const presentation = getCarrierConnectionPresentation(status);

  return (
    <Badge variant={presentation.variant} dot>
      {presentation.label}
    </Badge>
  );
}
