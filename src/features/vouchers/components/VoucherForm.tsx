import { useEffect, useRef, useState } from 'react';
import { useForm, FormProvider, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { RotateCcw } from 'lucide-react';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { FormToggle } from '@/shared/components/form/FormToggle';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { toast } from '@/shared/stores/uiStore';
import { formatMoney } from '@/shared/utils/formatMoney';
import { formatDateTime } from '@/shared/utils/formatDate';
import { AppError } from '@/shared/types/api.types';
import { voucherSchema, type VoucherFormValues } from '../schemas/voucherSchema';
import type { Voucher } from '../types/voucher.types';
import { useCreateVoucher } from '../hooks/useCreateVoucher';
import { useUpdateVoucher } from '../hooks/useUpdateVoucher';
import { useVoucherPromotionOptions, type VoucherPromotionOption } from '../hooks/useVoucherPromotionOptions';
import { classifyVoucherWriteError, voucherDiscount, voucherWriteMessages } from '../lib/voucherModel';
import { VoucherFacts, VoucherPanel } from './VoucherPanel';
import { VoucherDateInput } from './VoucherDateInput';
import { voucherFormDefaults, voucherPatch, voucherWindow } from '../lib/voucherEditor';

const SCOPE_LABELS: Record<string, string> = {
  ORDER: 'Toàn đơn', PRODUCT: 'Sản phẩm', CATEGORY: 'Danh mục', BRAND: 'Thương hiệu', SHIPPING: 'Phí vận chuyển',
};
const API_FIELDS = {
  startDate: 'startDay', endDate: 'endDay', code: 'code', promotionId: 'promotionId',
  usageLimit: 'usageLimit', usageLimitPerUser: 'usageLimitPerUser',
} as const;

interface VoucherFormProps {
  voucher?: Voucher;
  canWrite: boolean;
  canReadPromotion: boolean;
  recheckWrite: () => Promise<boolean>;
  onSuccess: () => void;
  onCancel: () => void;
  onReconcile: () => void;
}

export function VoucherForm({ voucher: initialVoucher, canWrite, canReadPromotion, recheckWrite, onSuccess, onCancel, onReconcile }: VoucherFormProps) {
  // Keep the draft and its version together until an explicit reload remounts the form.
  const [voucher] = useState(initialVoucher);
  const isEditMode = voucher !== undefined;
  const form = useForm<VoucherFormValues>({
    resolver: zodResolver(voucherSchema(voucher)),
    defaultValues: voucherFormDefaults(voucher),
  });
  const [review, setReview] = useState<VoucherFormValues | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);
  const [issue, setIssue] = useState<keyof typeof voucherWriteMessages | 'unchanged'>();
  const committing = useRef(false);
  const [promoPage, setPromoPage] = useState(0);
  const [promoSearch, setPromoSearch] = useState('');
  const [pickedPromo, setPickedPromo] = useState<VoucherPromotionOption>();
  const promotions = useVoucherPromotionOptions(!isEditMode && canReadPromotion, promoPage, promoSearch, true);
  const promoRows = promotions.isSuccess ? promotions.data.items.filter(({ scope }) => scope !== 'SHIPPING') : [];
  const displayedPromos = pickedPromo && !promoRows.some(({ id }) => id === pickedPromo.id)
    ? [pickedPromo, ...promoRows] : promoRows;
  const selectedId = useWatch({ control: form.control, name: 'promotionId' });
  const selectedPromo = promoRows.find(({ id }) => id === selectedId);
  useEffect(() => {
    if (selectedPromo) setPickedPromo(selectedPromo);
    else if (!selectedId) setPickedPromo(undefined);
  }, [selectedId, selectedPromo]);
  const preferenceActive = useWatch({ control: form.control, name: 'active' });
  const context = voucher ?? (canReadPromotion && !promotions.isError ? pickedPromo : undefined);
  const blockedSave = issue === 'unversioned' || issue === 'conflict' || issue === 'uncertain' || issue === 'missing' || issue === 'forbidden';
  const canReview = canWrite && !blockedSave && (isEditMode || canReadPromotion && !promotions.isError);
  const createVoucher = useCreateVoucher();
  const updateVoucher = useUpdateVoucher(voucher?.id ?? '');

  useBeforeUnload(form.formState.isDirty, 'Bạn có thay đổi chưa lưu.');

  const confirm = async () => {
    if (!review || !canReview || committing.current) return;
    const [startDate, endDate] = voucherWindow(review, voucher);
    if (!startDate || !endDate) return;

    committing.current = true;
    setCommitBusy(true);
    try {
      if (!await recheckWrite()) {
        setIssue('forbidden');
        setReview(null);
        return;
      }
      if (voucher) {
        if (!voucher.writeVersion) {
          setReview(null);
          setIssue('unversioned');
          return;
        }
        const payload = voucherPatch(review, voucher, startDate, endDate);
        if (!Object.keys(payload).length) {
          setReview(null);
          setIssue('unchanged');
          return;
        }
        await updateVoucher.mutateAsync({ ...payload, writeVersion: voucher.writeVersion });
      } else {
        await createVoucher.mutateAsync({
          code: review.code || null,
          promotionId: review.promotionId,
          usageLimit: review.usageLimit,
          usageLimitPerUser: review.usageLimitPerUser,
          startDate,
          endDate,
        });
      }
      toast.success(voucher ? 'Đã lưu thay đổi mã giảm giá.' : 'Đã tạo mã giảm giá.');
      onSuccess();
    } catch (error) {
      const outcome = classifyVoucherWriteError(error);
      setReview(null);
      setIssue(outcome);
      if (outcome === 'duplicate') {
        form.setError('code', { message: voucherWriteMessages.duplicate });
      } else if (error instanceof AppError && error.fieldErrors) {
        for (const { field } of error.fieldErrors) {
          if (Object.prototype.hasOwnProperty.call(API_FIELDS, field)) {
            form.setError(API_FIELDS[field as keyof typeof API_FIELDS], { message: 'Máy chủ không chấp nhận giá trị này.' });
          }
        }
      }
    } finally {
      setCommitBusy(false);
      committing.current = false;
    }
  };

  const openReview = form.handleSubmit((values) => {
    if (!canReview) return;
    if (!voucher && values.promotionId !== pickedPromo?.id) {
      form.setError('promotionId', { message: 'Chọn một khuyến mãi từ danh sách.' });
      return;
    }
    setIssue(undefined);
    setReview(values);
  });

  const reviewWindow = review ? voucherWindow(review, voucher) : [];

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(event) => void openReview(event)} className="space-y-4">
        <fieldset disabled={!canWrite || commitBusy || blockedSave} className="grid min-w-0 items-start gap-4 min-[851px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <VoucherPanel title="Thông tin mã giảm giá">
              <div className="flex items-start gap-2">
                <FormField className="min-w-0 flex-1" name="code" label="Mã áp dụng"
                  autoComplete="off" disabled={isEditMode} placeholder="Ví dụ: LOCEN100"
                  hint={isEditMode ? 'Không đổi được mã sau khi tạo.' : 'Bỏ trống để hệ thống cấp mã tự động.'} />
                {!isEditMode && (
                  <Button variant="secondary" size="icon-sm" className="mt-6" type="button"
                    onClick={() => form.setValue('code', '', { shouldDirty: true, shouldValidate: true })}
                    aria-label="Xóa mã để tự sinh"><RotateCcw className="size-4" aria-hidden /></Button>
                )}
              </div>
              {isEditMode ? (
                <FormSelect name="promotionId" label="Khuyến mãi" options={[{ value: voucher.promotionId, label: voucher.promotionName }]}
                  disabled hint="Không đổi được khuyến mãi liên kết sau khi tạo." />
              ) : canReadPromotion ? (
                <div className="space-y-2">
                  <Input value={promoSearch} aria-label="Tìm tên khuyến mãi" placeholder="Tìm tên khuyến mãi"
                    onChange={(event) => { setPromoPage(0); setPromoSearch(event.target.value); }} />
                  <FormSelect name="promotionId" label="Khuyến mãi" required
                    disabled={promotions.isError} options={[
                      { value: '', label: promotions.isPending ? 'Đang tải khuyến mãi…' : 'Chọn khuyến mãi' },
                      ...displayedPromos.map(({ id, name }) => ({ value: id, label: name })),
                    ]} />
                  {promotions.isError && (
                    <div className="flex flex-wrap items-center gap-2 text-sm text-danger-700" role="alert">
                      Không tải được danh sách khuyến mãi.
                      <Button size="sm" variant="secondary" type="button" onClick={() => void promotions.refetch()}>Tải lại</Button>
                    </div>
                  )}
                  {promotions.isSuccess && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Button type="button" size="sm" variant="secondary" disabled={!promotions.data.hasPrevious} onClick={() => setPromoPage((page) => page - 1)}>Trang trước</Button>
                      Trang {promoPage + 1}
                      <Button type="button" size="sm" variant="secondary" disabled={!promotions.data.hasNext} onClick={() => setPromoPage((page) => page + 1)}>Trang sau</Button>
                    </div>
                  )}
                  {!promotions.isPending && !promotions.isError && !promoRows.length && <p className="text-xs text-muted">Không tìm thấy khuyến mãi phù hợp trên trang này.</p>}
                </div>
              ) : <p className="text-sm text-muted" role="alert">Cần quyền đọc khuyến mãi để chọn khuyến mãi liên kết.</p>}
            </VoucherPanel>
            <VoucherPanel title="Thời gian và giới hạn">
              <p className="text-xs text-muted">Thời gian theo giờ Việt Nam (UTC+7).</p>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_5rem] gap-2">
                  <Controller name="startDay" control={form.control} render={({ field, fieldState }) => (
                    <VoucherDateInput {...field} label="Ngày bắt đầu" issue={fieldState.error?.message} required />
                  )} />
                  <FormField name="startTime" label="Giờ bắt đầu" placeholder="HH:mm" required />
                </div>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_5rem] gap-2">
                  <Controller name="endDay" control={form.control} render={({ field, fieldState }) => (
                    <VoucherDateInput {...field} label="Ngày kết thúc" issue={fieldState.error?.message} required />
                  )} />
                  <FormField name="endTime" label="Giờ kết thúc" placeholder="HH:mm" required />
                </div>
                <FormField name="usageLimit" label="Tổng lượt tối đa" type="number"
                  hint={voucher?.usageLimit != null ? 'Để trống sẽ giữ giới hạn hiện tại.' : 'Để trống nếu không giới hạn.'} />
                <FormField name="usageLimitPerUser" label="Lượt tối đa mỗi khách" type="number"
                  hint={voucher?.usageLimitPerUser != null ? 'Để trống sẽ giữ giới hạn hiện tại.' : 'Để trống nếu không giới hạn.'} />
              </div>
              {isEditMode && <FormToggle name="active" label="Đang bật" hint="Tắt sẽ ngừng áp dụng cho lượt sử dụng mới." />}
            </VoucherPanel>
          </div>
          <VoucherPanel title="Tóm tắt">
            <VoucherFacts entries={[
              ['Mức giảm', voucherDiscount(context)],
              ...(context?.maxDiscountAmount != null ? [['Giảm tối đa', formatMoney(context.maxDiscountAmount)] as const] : []),
              ...(context?.minimumOrderAmount != null ? [['Đơn tối thiểu', formatMoney(context.minimumOrderAmount)] as const] : []),
              ...(!voucher && context && 'scope' in context ? [['Phạm vi', SCOPE_LABELS[context.scope] ?? '—'] as const] : []),
              ['Trạng thái', <Badge variant={preferenceActive ? 'success' : 'default'}>{preferenceActive ? 'Bật' : 'Tắt'}</Badge>],
              ...(voucher ? [['Đã sử dụng', `${voucher.usageCount} / ${voucher.usageLimit ?? '∞'}`] as const] : []),
            ]} />
            <p className="text-xs text-muted">Khuyến mãi liên kết quyết định mức giảm và điều kiện áp dụng. Lịch sử dùng giữ khoản tiền đã ghi nhận.</p>
          </VoucherPanel>
        </fieldset>

        {Object.keys(form.formState.errors).length > 0 && <p className="text-sm text-danger-700" role="alert">Kiểm tra các trường được đánh dấu.</p>}
        {issue && (
          <div role="alert" className="space-y-2 rounded-md border border-line bg-surface p-3 text-sm">
            <p>{issue === 'unchanged' ? 'Chưa có thay đổi để lưu.' : voucherWriteMessages[issue]}</p>
            {blockedSave && <Button size="sm" type="button" variant="secondary" onClick={onReconcile}>
              {voucher ? 'Tải lại bản ghi' : 'Đối chiếu danh sách mã giảm giá'}
            </Button>}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="secondary" onClick={() => { if (form.formState.isDirty) setCancelOpen(true); else onCancel(); }}>Hủy</Button>
          <Button type="submit" disabled={!canReview || commitBusy}>Xem lại</Button>
        </div>
      </form>
      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Bỏ thay đổi chưa lưu?"
        footer={<>
          <Button type="button" variant="secondary" onClick={() => setCancelOpen(false)}>Tiếp tục chỉnh sửa</Button>
          <Button type="button" variant="danger" onClick={onCancel}>Bỏ thay đổi</Button>
        </>}>
        <p className="text-sm text-muted">Các trường đã thay đổi sẽ không được lưu.</p>
      </Modal>
      <Modal open={review != null} onClose={() => setReview(null)} closeDisabled={commitBusy}
        title={isEditMode ? 'Xác nhận lưu thay đổi' : 'Xác nhận tạo mã giảm giá'}
        footer={<>
          <Button type="button" variant="secondary" disabled={commitBusy} onClick={() => setReview(null)}>Quay lại chỉnh sửa</Button>
          <Button type="button" disabled={!canReview} isLoading={commitBusy} onClick={() => void confirm()}>
            {isEditMode ? 'Lưu thay đổi' : 'Tạo mã giảm giá'}
          </Button>
        </>}>
        {review && <VoucherFacts entries={[
          ['Mã áp dụng', review.code || 'Tạo mã tự động'],
          ['Khuyến mãi', voucher?.promotionName ?? pickedPromo?.name ?? '—'],
          ['Mức giảm hiện hành', voucherDiscount(context)],
          ['Thời gian hiệu lực (giờ Việt Nam)', `${formatDateTime(reviewWindow[0])} – ${formatDateTime(reviewWindow[1])}`],
          ['Tổng lượt tối đa', review.usageLimit ?? voucher?.usageLimit ?? 'Không giới hạn'],
          ['Lượt tối đa mỗi khách', review.usageLimitPerUser ?? voucher?.usageLimitPerUser ?? 'Không giới hạn'],
          ['Trạng thái cấu hình', review.active ? 'Bật' : 'Tắt'],
        ]} />}
      </Modal>
    </FormProvider>
  );
}
