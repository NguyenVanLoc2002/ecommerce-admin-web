import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { FormProvider, useForm } from 'react-hook-form';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import type { z } from 'zod';
import { routes } from '@/constants/routes';
import { FormField } from '@/shared/components/form';
import { FormFooter } from '@/shared/components/form/FormFooter';
import { NotFoundState } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button, Select } from '@/shared/components/ui';
import { SafeImage } from '@/shared/components/ui/SafeImage';
import { useBeforeUnload } from '@/shared/hooks/useBeforeUnload';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { LoyaltyReadState } from '../components/LoyaltyReadState';
import { useLoyaltyMutation, usePrograms, useReward } from '../hooks/useLoyalty';
import { rewardSchema, safeImageUrl } from '../lib/loyaltyForms';
import { backendCode, forbidden, idPattern, loyaltyErrorText } from '../lib/loyaltyModel';
import { loyaltyService } from '../services/loyaltyService';
import type { Program, Reward, RewardInput } from '../types/loyalty.types';

type Values = z.infer<typeof rewardSchema>;

export function LoyaltyRewardFormPage() {
  const { rewardId } = useParams();
  const query = useReward(rewardId && idPattern.test(rewardId) ? rewardId : undefined);
  if (rewardId && !idPattern.test(rewardId)) return <NotFoundState />;
  if (rewardId && (query.isError || !query.data)) return <LoyaltyReadState error={query.error} retry={() => void query.refetch()} />;
  return <RewardForm key={query.data?.version ?? rewardId ?? 'new'} record={query.data} refresh={() => void query.refetch()} />;
}

function RewardForm({ record, refresh }: { record?: Reward; refresh: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const candidate: unknown = (location.state as { back?: unknown } | null)?.back;
  const back = typeof candidate === 'string' && (candidate === routes.loyalty.rewards || candidate.startsWith(routes.loyalty.rewards + '?'))
    ? candidate : routes.loyalty.rewards;
  const form = useForm<Values>({
    resolver: zodResolver(rewardSchema),
    defaultValues: {
      programId: record?.programId ?? '', name: record?.name ?? '', description: record?.description ?? '',
      imageUrl: record?.imageUrl ?? '', points: record ? String(record.points) : '', availableStock: record ? String(record.availableStock) : '',
      customerLimit: record ? String(record.customerLimit) : '',
    },
  });
  const write = useLoyaltyMutation<RewardInput, Reward>(
    `reward:${record?.id ?? 'new'}:save`, (body, key) => loyaltyService.saveReward(record?.id, body, key),
  );
  const blocked = forbidden(write.error) || backendCode(write.error) === 'CONCURRENT_MODIFICATION';
  const readOnly = write.isPending || blocked;
  const photo = safeImageUrl(form.watch('imageUrl'));
  const [preview, setPreview] = useState(false);
  useBeforeUnload(form.formState.isDirty, 'Bạn có thay đổi chưa lưu.');

  const leave = () => {
    if (!form.formState.isDirty || window.confirm('Rời trang và bỏ thay đổi chưa lưu?')) navigate(back);
  };
  const onSubmit = form.handleSubmit(async (values) => {
    if (readOnly) return;
    const fields = form.getValues();
    try {
      await write.mutateAsync({
        programId: record?.programId ?? values.programId, name: values.name,
        description: values.description || null, imageUrl: values.imageUrl || null,
        points: Number(values.points), availableStock: Number(values.availableStock), customerLimit: Number(values.customerLimit),
        version: record?.version,
      });
      toast.success('Đã lưu quà đổi điểm.');
      navigate(back, { replace: true });
    } catch (error) {
      if (error instanceof AppError) error.fieldErrors?.forEach(({ field }) => {
        if (Object.prototype.hasOwnProperty.call(fields, field)) form.setError(field as keyof Values, { message: 'Giá trị không hợp lệ theo máy chủ.' });
      });
    }
  });
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Button variant="ghost" onClick={leave} disabled={write.isPending} leftIcon={<ArrowLeft className="size-4" />}>Về danh mục quà</Button>
      <PageHeader title={record ? 'Chỉnh sửa quà' : 'Tạo quà đổi điểm'} description="Giá điểm và thông tin của lượt đổi đã tiếp nhận không thay đổi khi chỉnh sửa." />
      <FormProvider {...form}>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 space-y-4">
              <section className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-5" aria-labelledby="loyalty-reward-info">
                <h2 id="loyalty-reward-info" className="font-semibold text-ink">Thông tin quà</h2>
                {record ? <div><p className="text-sm text-muted">Chương trình</p><p className="break-words font-medium">{record.program.name}</p></div> : (
                  <ProgramPicker
                    value={form.watch('programId')}
                    error={form.formState.errors.programId?.message}
                    onChange={(program) => form.setValue('programId', program, { shouldDirty: true, shouldValidate: true })}
                    disabled={readOnly}
                  />
                )}
                <FormField name="name" label="Tên quà" disabled={readOnly} required />
                <FormField name="description" label="Mô tả" multiline disabled={readOnly} />
              </section>
              <section className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-5" aria-labelledby="loyalty-reward-terms">
                <h2 id="loyalty-reward-terms" className="font-semibold text-ink">Điều kiện đổi</h2>
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <FormField name="points" label="Số điểm cần để đổi" required disabled={readOnly} />
                  <FormField name="availableStock" label="Số lượng có thể phân phối" hint="Không bao gồm số đã phân phối hoặc giữ cho lượt đổi." required disabled={readOnly} />
                </div>
                <FormField name="customerLimit" label="Giới hạn mỗi khách" required disabled={readOnly} />
              </section>
            </div>
            <section className="min-w-0 space-y-4 rounded-lg border border-line bg-surface p-5" aria-labelledby="loyalty-reward-image">
              <h2 id="loyalty-reward-image" className="font-semibold text-ink">Hình ảnh</h2>
              <SafeImage src={photo && preview ? photo : record?.imageUrl === photo ? photo : undefined} alt="Ảnh xem trước của quà" className="aspect-video w-full rounded-lg object-contain" />
              <FormField name="imageUrl" label="URL hình ảnh" hint="Tùy chọn. Dùng URL HTTP(S) ổn định và được phép sử dụng." disabled={readOnly} />
              {photo && record?.imageUrl !== photo && <Button type="button" variant="secondary" size="sm" onClick={() => setPreview((value) => !value)}>{preview ? 'Ẩn xem trước ảnh' : 'Xem trước ảnh'}</Button>}
            </section>
          </div>
          {write.isError && <p className="text-sm text-danger-700" role="alert">{loyaltyErrorText(write.error)}</p>}
          <FormFooter status={record ? (record.published ? 'Đã công bố' : 'Chưa công bố') : 'Quà mới chưa công bố'}>
            <Button type="button" variant="secondary" disabled={write.isPending} onClick={leave}>Hủy</Button>
            {blocked && !forbidden(write.error) && <Button type="button" onClick={refresh}>Tải lại phiên bản</Button>}
            {!blocked && <Button type="submit" disabled={write.isPending}>{write.isPending ? 'Đang lưu…' : write.isError ? 'Thử lại' : 'Lưu quà'}</Button>}
          </FormFooter>
        </form>
      </FormProvider>
    </div>
  );
}

function ProgramPicker({ value, error, onChange, disabled }: {
  value: string; error?: string; onChange: (id: string) => void; disabled: boolean;
}) {
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<Program>();
  const query = usePrograms({ page, size: 20 });
  const items = query.data?.items ?? [];
  const options = selection && !items.some((entry) => entry.id === selection.id) ? [selection, ...items] : items;
  if (query.isError) return <LoyaltyReadState error={query.error} retry={() => void query.refetch()} />;
  return <div className="space-y-2">
    <label htmlFor="loyalty-program-select" className="text-sm font-medium">Chương trình <span aria-hidden className="text-danger-700">*</span></label>
    <Select
      id="loyalty-program-select" value={value} aria-required aria-describedby={error ? 'program-select-error' : undefined}
      options={options.map((program) => ({ value: program.id, label: program.name }))}
      placeholder={query.isPending ? 'Đang tải…' : items.length ? 'Chọn chương trình' : 'Không có chương trình'}
      disabled={disabled || query.isPending || options.length === 0} error={Boolean(error)}
      onChange={(event) => {
        setSelection(options.find((program) => program.id === event.target.value));
        onChange(event.target.value);
      }}
    />
    {error && <p id="program-select-error" className="text-xs text-danger-700">{error}</p>}
    {(query.data?.totalPages ?? 0) > 1 && <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" disabled={disabled || page === 0} onClick={() => setPage(page - 1)}>Trang trước</Button>
      <span className="text-xs text-muted" aria-live="polite">Trang {page + 1}</span>
      <Button variant="secondary" size="sm" disabled={disabled || !query.data?.hasNext} onClick={() => setPage(page + 1)}>Trang sau</Button>
    </div>}
  </div>;
}
