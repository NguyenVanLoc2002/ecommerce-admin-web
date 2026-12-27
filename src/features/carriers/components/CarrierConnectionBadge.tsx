import { Badge } from '@/shared/components/ui/Badge';

type ConnectionVariant = 'default' | 'success' | 'danger';

function normalizeStatus(status: string | null | undefined) {
  return status?.trim().toUpperCase() ?? '';
}

function getCarrierConnectionPresentation(
  status: string | null | undefined,
  hasConfiguration: boolean | undefined,
): {
  label: string;
  variant: ConnectionVariant;
} {
  switch (normalizeStatus(status)) {
    case 'CONNECTED':
      return { label: 'Đã kết nối', variant: 'success' };
    case 'FAILED':
      return { label: 'Thất bại', variant: 'danger' };
    case 'NOT_CONFIGURED':
      return { label: hasConfiguration ? 'Chưa xác minh' : 'Chưa cấu hình', variant: 'default' };
    default:
      return { label: hasConfiguration === false ? 'Chưa cấu hình' : 'Chưa kiểm tra', variant: 'default' };
  }
}

interface CarrierConnectionBadgeProps {
  status: string | null | undefined;
  hasConfiguration?: boolean;
}

export function CarrierConnectionBadge({ status, hasConfiguration }: CarrierConnectionBadgeProps) {
  const presentation = getCarrierConnectionPresentation(status, hasConfiguration);

  return (
    <Badge variant={presentation.variant} dot>
      {presentation.label}
    </Badge>
  );
}
