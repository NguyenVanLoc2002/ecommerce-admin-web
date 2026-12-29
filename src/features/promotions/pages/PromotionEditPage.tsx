import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { Badge } from '@/shared/components/ui/Badge';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { AppError } from '@/shared/types/api.types';
import { useMarketingPermission } from '@/features/marketing/useMarketingPermission';
import { toast } from '@/shared/stores/uiStore';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { routes } from '@/constants/routes';
import { usePromotion } from '../hooks/usePromotion';
import { PromotionForm, PromotionPanel } from '../components/PromotionForm';
import { RuleList } from '../components/RuleList';
import { SCOPE_LABELS, displayDiscount, promotionSchedule } from '../lib/promotionPresentation';

export function PromotionEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const access = useMarketingPermission('promotion');
  const { confirm } = useConfirmDialog();
  const [dirty, setDirty] = useState(false);
  const isEdit = id !== undefined;
  const { data, isLoading, isError, error, refetch } = usePromotion(access.canRead ? id : undefined);
  const [resetKey, setResetKey] = useState(0);
  const promotion = isError ? undefined : data;
  const isNotFound = error instanceof AppError && error.code === 'PROMOTION_NOT_FOUND';
  const title = isEdit ? (access.canWrite ? 'Chỉnh sửa khuyến mãi' : 'Chi tiết khuyến mãi') : 'Tạo khuyến mãi';

  useBreadcrumbLabel(id ? routes.promotions.edit(id) : undefined, promotion?.name ?? (isEdit ? title : undefined));

  if (!access.pending && !access.error && (!access.canRead || (!isEdit && !access.canWrite))) {
    return <Navigate to="/403" replace />;
  }

  async function reload() {
    const result = await refetch();
    if (result.isSuccess) setResetKey((key) => key + 1);
  }

  async function goBack() {
    if (dirty && !(await confirm({
      title: 'Rời biểu mẫu?',
      description: 'Những thay đổi chưa lưu sẽ không được giữ lại.',
      confirmLabel: 'Rời biểu mẫu',
      cancelLabel: 'Tiếp tục chỉnh sửa',
      variant: 'destructive',
    }))) return;
    navigate(routes.promotions.list);
  }

  async function copyId() {
    if (!promotion) return;
    try {
      await navigator.clipboard.writeText(promotion.id);
      toast.success('Đã sao chép ID khuyến mãi.');
    } catch {
      toast.error('Không sao chép được. Bạn có thể chọn ID để sao chép.');
    }
  }

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-4 p-4 sm:p-6 lg:p-8">
        <Button type="button" variant="link" className="text-sm font-semibold" leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => void goBack()}>Về danh sách khuyến mãi</Button>
        <PageHeader title={title} />
        {!isEdit && access.canWrite && <p className="text-sm text-muted">
          Sau khi lưu, thêm hoặc gỡ điều kiện trong mục Điều kiện áp dụng trên trang chỉnh sửa.
        </p>}
        {access.pending || isLoading ? <SkeletonTable rows={5} /> : null}
        {access.error && <ErrorCard message="Không xác minh được quyền khuyến mãi." onRetry={() => void access.refetch()} />}
        {!access.error && isEdit && isNotFound && <NotFoundState title="Không tìm thấy khuyến mãi" message="Bản ghi không còn khả dụng hoặc đã bị xóa." />}
        {!access.error && isEdit && isError && !isNotFound && (
          <ErrorCard message="Không thể tải khuyến mãi. Tài khoản có thể không còn quyền truy cập." onRetry={() => void refetch()} />
        )}
        {!access.error && promotion && (
          <section className="min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5">
            <h2 className="mb-2 break-words font-semibold text-ink">{promotion.name}</h2>
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 text-muted [overflow-wrap:anywhere]">Mã khuyến mãi: {promotion.id}</span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Sao chép ID khuyến mãi" onClick={() => void copyId()}>
                <Copy className="h-4 w-4" />
              </Button>
              <Badge dot variant={promotion.active ? 'success' : 'default'}>{promotion.active ? 'Bật' : 'Tắt'}</Badge>
              {promotionSchedule(promotion) && <span className="text-muted">{promotionSchedule(promotion)}</span>}
            </div>
          </section>
        )}
        {!access.error && access.canWrite && (!isEdit || promotion) && (
          <PromotionForm key={`${id ?? 'create'}:${resetKey}`} promotion={promotion} recheckWrite={access.recheckWrite} onDirtyState={setDirty}
            onCancel={() => navigate(routes.promotions.list)}
            onReload={reload}
            onSuccess={(saved, created) => {
              if (created && saved.id) {
                navigate(routes.promotions.edit(saved.id), { replace: true });
              } else if (created) {
                navigate(routes.promotions.list);
              } else {
                void reload();
              }
            }} />
        )}
        {!access.error && promotion && !access.canWrite && (
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <PromotionPanel title="Thông tin khuyến mãi">
              <p className="whitespace-pre-wrap break-words text-sm">{promotion.description || 'Chưa có mô tả.'}</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted">Phạm vi</dt><dd>{SCOPE_LABELS[promotion.scope]}</dd></div>
                <div><dt className="text-muted">Bắt đầu</dt><dd>{formatDateTime(promotion.startDate)}</dd></div>
                <div><dt className="text-muted">Kết thúc</dt><dd>{formatDateTime(promotion.endDate)}</dd></div>
                <div><dt className="text-muted">Đơn tối thiểu</dt><dd>{formatMoney(promotion.minimumOrderAmount)}</dd></div>
              </dl>
            </PromotionPanel>
            <PromotionPanel title="Tóm tắt">
              <dl className="space-y-3 text-sm">
                <div><dt className="text-muted">Mức giảm</dt><dd className="font-semibold tabular-nums">{displayDiscount(promotion.discountType, promotion.discountValue)}</dd></div>
                {promotion.maxDiscountAmount != null && <div><dt className="text-muted">Giảm tối đa</dt><dd>{formatMoney(promotion.maxDiscountAmount)}</dd></div>}
                <div><dt className="text-muted">Đã sử dụng</dt><dd>{promotion.usageCount} / {promotion.usageLimit ?? '∞'}</dd></div>
              </dl>
            </PromotionPanel>
          </div>
        )}
        {!access.error && promotion && (
          <RuleList promotionId={promotion.id} scope={promotion.scope} rules={promotion.rules}
            canWrite={access.canWrite} recheckWrite={access.recheckWrite} />
        )}
      </div>
    </AdminLayout>
  );
}
