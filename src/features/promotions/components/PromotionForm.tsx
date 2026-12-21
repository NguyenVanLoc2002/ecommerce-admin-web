import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { FormToggle } from '@/shared/components/form/FormToggle';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { Modal } from '@/shared/components/ui/Modal';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { promotionSchema, type PromotionFormValues } from '../schemas/promotionSchema';
import type { Promotion, UpdatePromotionRequest } from '../types/promotion.types';
import { useCreatePromotion } from '../hooks/useCreatePromotion';
import { useUpdatePromotion } from '../hooks/useUpdatePromotion';
import { SCOPE_LABELS, displayDiscount, promotionWriteFailure } from '../lib/promotionPresentation';
import { PromotionDateField } from './PromotionDateField';

const DISCOUNT_OPTIONS = [
  { value: 'PERCENTAGE', label: 'Phần trăm (%)' },
  { value: 'FIXED_AMOUNT', label: 'Số tiền cố định' },
];
const scopeOptions = (legacyShipping: boolean) => Object.entries(SCOPE_LABELS)
  .filter(([value]) => legacyShipping || value !== 'SHIPPING')
  .map(([value, label]) => ({ value, label }));

export function PromotionPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-3 text-base font-semibold text-ink sm:px-5">{title}</h2>
      <div className="min-w-0 space-y-3 px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

interface PromotionFormProps {
  promotion?: Promotion;
  onSuccess: (promotion: Promotion, created: boolean) => void;
  onCancel: () => void;
  onReload: () => Promise<void>;
  recheckWrite: () => Promise<boolean>;
  onDirtyState: (dirty: boolean) => void;
}

function configRows(values: PromotionFormValues, uses: number): Array<[string, string]> {
  return [
    ['Tên', values.name],
    ['Mô tả', values.description || '—'],
    ['Phạm vi', SCOPE_LABELS[values.scope]],
    ['Kiểu giảm', values.discountType === 'PERCENTAGE' ? 'Phần trăm' : 'Số tiền cố định'],
    ['Mức giảm', displayDiscount(values.discountType, values.discountValue)],
    ...(values.discountType === 'PERCENTAGE' ? [
      ['Giảm tối đa', values.maxDiscountAmount == null ? 'Không đặt' : formatMoney(values.maxDiscountAmount)],
    ] as [string, string][] : []),
    ['Đơn tối thiểu', values.minimumOrderAmount == null ? 'Không đặt' : formatMoney(values.minimumOrderAmount)],
    ['Bắt đầu', formatDateTime(values.startDate)],
    ['Kết thúc', formatDateTime(values.endDate)],
    ['Đã dùng / giới hạn', `${uses} / ${values.usageLimit ?? '∞'}`],
    ['Bật/tắt', values.active === false ? 'Tắt' : 'Bật'],
  ];
}

export function PromotionForm({ promotion, onSuccess, onCancel, onReload, recheckWrite, onDirtyState }: PromotionFormProps) {
  // A background refetch must not advance the version of an open draft.
  const [writeVersion] = useState(promotion?.writeVersion);
  const [baseline] = useState<PromotionFormValues>(() => promotion
    ? { ...promotion, description: promotion.description ?? '', maxDiscountAmount: promotion.maxDiscountAmount ?? undefined,
        minimumOrderAmount: promotion.minimumOrderAmount ?? undefined, usageLimit: promotion.usageLimit ?? undefined }
    : { name: '', description: '', discountType: 'PERCENTAGE', discountValue: undefined as unknown as number,
        scope: 'ORDER', startDate: '', endDate: '', active: true });
  const form = useForm<PromotionFormValues>({
    resolver: zodResolver(promotionSchema),
    defaultValues: baseline,
  });
  const { confirm } = useConfirmDialog();
  const discountType = form.watch('discountType');
  const values = form.watch();
  const isDirty = form.formState.isDirty;
  useBeforeUnload(isDirty, 'Bạn có thay đổi chưa lưu.');
  useEffect(() => { onDirtyState(isDirty); }, [isDirty, onDirtyState]);

  const create = useCreatePromotion();
  const update = useUpdatePromotion(promotion?.id ?? '');
  const busyLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<PromotionFormValues>();
  const [failure, setFailure] = useState<{ message: string; blocked: boolean }>();

  function showReview(next: PromotionFormValues) {
    if (failure?.blocked || busyLock.current) return;
    setFailure(undefined);
    if (!promotion && next.scope === 'SHIPPING') {
      form.setError('scope', { message: 'Phí vận chuyển chưa được hỗ trợ khi thanh toán.' }, { shouldFocus: true });
      return;
    }
    if (promotion) {
      const unchangedWhenBlank = [
        ['maxDiscountAmount', 'Trần giảm'],
        ['minimumOrderAmount', 'Giá trị đơn tối thiểu'],
        ['usageLimit', 'Giới hạn lượt'],
      ] as const;
      for (const [key, label] of unchangedWhenBlank) {
        if (baseline[key] != null && next[key] == null) {
          form.setError(key, { message: `${label} không thể xóa bằng trường trống. Nhập lại giá trị hiện tại hoặc giá trị mới.` }, { shouldFocus: true });
          return;
        }
      }
    }
    setReview(next);
  }

  async function submit() {
    if (busyLock.current || failure?.blocked || !review) return;
    busyLock.current = true;
    setBusy(true);
    try {
      if (!(await recheckWrite())) {
        setReview(undefined);
        setFailure({ message: 'Không xác minh được quyền ghi khuyến mãi. Vui lòng tải lại trước khi tiếp tục.', blocked: true });
        return;
      }
      const { name, description, discountValue, discountType, scope, maxDiscountAmount,
        minimumOrderAmount, startDate, endDate, usageLimit, active } = review;
      const changes = {
        name, description, discountValue,
        maxDiscountAmount: discountType === 'PERCENTAGE' ? maxDiscountAmount : undefined,
        minimumOrderAmount, startDate, endDate, usageLimit,
      };
      let saved: Promotion;
      if (promotion) {
        // Send only changed fields to avoid overwriting unrelated concurrent edits.
        if (!writeVersion) {
          setReview(undefined);
          setFailure({ message: 'Thiếu phiên bản khuyến mãi. Hãy tải lại bản ghi trước khi lưu.', blocked: true });
          return;
        }
        const patch: Omit<UpdatePromotionRequest, 'writeVersion'> = {};
        const comparable = { ...changes, active };
        for (const key of Object.keys(comparable) as (keyof typeof comparable)[]) {
          if (comparable[key] !== undefined && comparable[key] !== baseline[key]) Object.assign(patch, { [key]: comparable[key] });
        }
        if (!Object.keys(patch).length) {
          setReview(undefined);
          setFailure({ message: 'Không có thay đổi để lưu.', blocked: false });
          return;
        }
        saved = await update.mutateAsync({ ...patch, writeVersion });
      } else {
        saved = await create.mutateAsync({ ...changes, description: description || undefined, discountType, scope });
      }
      toast.success(promotion ? 'Đã lưu thay đổi khuyến mãi.' : 'Đã tạo khuyến mãi.');
      setReview(undefined);
      form.reset(review);
      onSuccess(saved, !promotion);
    } catch (error) {
      setReview(undefined);
      if (error instanceof AppError && error.fieldErrors?.length) {
        const assignable = new Set(Object.keys(baseline));
        for (const { field } of error.fieldErrors) {
          if (assignable.has(field)) form.setError(field as keyof PromotionFormValues, { message: 'Giá trị không hợp lệ theo yêu cầu của máy chủ.' });
        }
      }
      setFailure(promotionWriteFailure(error));
    } finally {
      busyLock.current = false;
      setBusy(false);
    }
  }

  async function cancel() {
    if (busyLock.current) return;
    if (!failure?.blocked && form.formState.isDirty && !(await confirm({
      title: 'Rời biểu mẫu?',
      description: 'Những thay đổi chưa lưu sẽ không được giữ lại.',
      confirmLabel: 'Rời biểu mẫu',
      cancelLabel: 'Tiếp tục chỉnh sửa',
      variant: 'destructive',
    }))) return;
    onCancel();
  }

  const priorRows = promotion ? new Map(configRows(baseline, promotion.usageCount)) : undefined;
  const reviewRows = review ? configRows(review, promotion?.usageCount ?? 0) : [];

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(event) => void form.handleSubmit(showReview)(event)} className="min-w-0 space-y-4">
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <PromotionPanel title="Thông tin khuyến mãi">
              <FormField name="name" label="Tên khuyến mãi" required placeholder="Ví dụ: Ưu đãi đơn hàng LOCEN" />
              <FormField name="description" label="Mô tả" multiline rows={3} placeholder="Mô tả điều kiện ưu đãi" />
              <FormSelect name="scope" label="Phạm vi" required options={scopeOptions(promotion?.scope === 'SHIPPING')}
                disabled={Boolean(promotion)} />
              {values.scope !== 'ORDER' && values.scope !== 'SHIPPING' && (
                <p className="text-xs text-muted">Đối tượng áp dụng được cấu hình riêng trong Điều kiện áp dụng sau khi tạo.</p>
              )}
            </PromotionPanel>
            <PromotionPanel title="Giá trị giảm">
              <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                <FormSelect name="discountType" label="Kiểu giảm" required options={DISCOUNT_OPTIONS} disabled={Boolean(promotion)} />
                <FormField name="discountValue" label={discountType === 'PERCENTAGE' ? 'Mức giảm (%)' : 'Mức giảm (VND)'}
                  required type="number" />
                {discountType === 'PERCENTAGE' && (
                  <FormField name="maxDiscountAmount" label="Giảm tối đa (VND)" type="number"
                    hint={promotion?.maxDiscountAmount != null ? 'Không thể xóa trần qua API hiện tại.' : undefined} />
                )}
                <FormField name="minimumOrderAmount" label="Đơn tối thiểu (VND)" type="number" />
              </div>
            </PromotionPanel>
            <PromotionPanel title="Hiệu lực và giới hạn">
              <p className="text-xs text-muted">Ngày và giờ theo giờ Việt Nam (UTC+7).</p>
              <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-2">
                <PromotionDateField name="startDate" label="Bắt đầu" />
                <PromotionDateField name="endDate" label="Kết thúc" />
              </div>
              <FormField name="usageLimit" label="Giới hạn lượt dùng" type="number"
                hint={promotion?.usageLimit != null ? 'Không thể xóa giới hạn hiện tại qua API.' : 'Để trống nếu không giới hạn.'} />
              {promotion
                ? <FormToggle name="active" label="Bật khuyến mãi" hint="Tắt để chặn lượt sử dụng mới." />
                : <p className="text-sm text-muted">Máy chủ mặc định bật sau khi tạo.</p>}
            </PromotionPanel>
          </div>
          <PromotionPanel title="Tóm tắt">
            <dl className="space-y-3 text-sm">
              <div><dt className="text-muted">Mức giảm</dt><dd className="font-semibold tabular-nums [overflow-wrap:anywhere]">{typeof values.discountValue === 'number' || String(values.discountValue ?? '') !== ''
                ? displayDiscount(discountType, Number(values.discountValue)) : '—'}</dd></div>
              <div><dt className="text-muted">Phạm vi</dt><dd className="font-semibold">{SCOPE_LABELS[values.scope]}</dd></div>
              <div><dt className="mb-1 text-muted">Bật/tắt</dt><dd><Badge dot variant={values.active === false ? 'default' : 'success'}>{values.active === false ? 'Tắt' : 'Bật'}</Badge></dd></div>
              <div><dt className="text-muted">Đã sử dụng</dt><dd className="font-semibold tabular-nums">{promotion?.usageCount ?? 0} / {values.usageLimit || '∞'}</dd></div>
            </dl>
          </PromotionPanel>
        </div>
        {failure && (
          <div role="alert" className="rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
            {failure.message}
            {failure.blocked && promotion && (
              <Button type="button" variant="secondary" size="sm" className="mt-2 block"
                onClick={() => void onReload()}>Tải lại bản ghi (bỏ thay đổi chưa lưu)</Button>
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2" data-testid="promotion-form-actions">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void cancel()}>{failure?.blocked && !promotion ? 'Về danh sách để đối chiếu' : 'Hủy'}</Button>
          <Button type="submit" disabled={busy || failure?.blocked}>Xem lại</Button>
        </div>
      </form>
      <Modal open={Boolean(review)} onClose={() => setReview(undefined)} title="Xem lại khuyến mãi" size="xl" closeDisabled={busy}
        description="Kiểm tra cấu hình trước khi xác nhận. Điều kiện áp dụng được lưu qua thao tác riêng."
        footer={
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setReview(undefined)}>Quay lại chỉnh sửa</Button>
            <Button type="button" isLoading={busy} onClick={() => void submit()}>{promotion ? 'Lưu thay đổi' : 'Tạo khuyến mãi'}</Button>
          </>
        }>
        <dl className="divide-y divide-line text-sm">
          {reviewRows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 [overflow-wrap:anywhere]">
                {priorRows && priorRows.get(label) !== value && <del className="block text-muted">{priorRows.get(label)}</del>}
                <span className="font-medium">{value}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Modal>
    </FormProvider>
  );
}
