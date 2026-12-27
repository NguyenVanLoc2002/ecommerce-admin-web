import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { FormField, FormSelect } from '@/shared/components/form';
import { Button } from '@/shared/components/ui/Button';
import {
  cohortFilterSchema,
  offerFilterSchema,
  segmentFilterSchema,
  type CohortFilters,
  type OfferFilters,
  type SegmentFilters,
} from '../schemas/customerAnalyticsSchema';
import { CUSTOMER_SEGMENTS } from '../types/customerAnalytics.types';
import { segmentLabels } from './customerAnalyticsFormatting';

const segmentOptions = [
  { value: '', label: 'Tất cả nhóm' },
  ...CUSTOMER_SEGMENTS.map((value) => ({ value, label: segmentLabels[value] })),
];

export function CustomerSegmentFilters({
  filters,
  onApply,
  onReset,
}: {
  filters: SegmentFilters;
  onApply: (filters: SegmentFilters) => void;
  onReset: () => void;
}) {
  const form = useForm({ defaultValues: filters, resolver: zodResolver(segmentFilterSchema) });

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit(onApply)(event);
        }}
        className="space-y-4"
        aria-label="Bộ lọc phân khúc"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <FormSelect name="segment" label="Nhóm khách hàng" options={segmentOptions} />
          <FormField name="lastPurchaseFrom" label="Lần mua cuối từ" type="date" />
          <FormField name="lastPurchaseTo" label="Lần mua cuối trước" type="date" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField name="minSuccessfulPurchases" label="Số đơn thành công từ" />
          <FormField name="maxSuccessfulPurchases" label="Số đơn thành công đến" />
          <FormField name="minNetCollected" label="Chi tiêu thuần tối thiểu (VND)" />
          <FormField name="maxNetCollected" label="Chi tiêu thuần tối đa (VND)" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Áp dụng bộ lọc</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              form.reset();
              onReset();
            }}
          >
            Đặt lại bộ lọc
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

const periodOptions = [
  { value: 'MONTH', label: 'Tháng' },
  { value: 'QUARTER', label: 'Quý' },
  { value: 'CUSTOM', label: 'Tùy chọn ngày' },
];

export function RepeatPurchaseFilters({
  filters,
  onApply,
}: {
  filters: CohortFilters;
  onApply: (filters: CohortFilters) => void;
}) {
  const form = useForm({ defaultValues: filters, resolver: zodResolver(cohortFilterSchema) });
  const period = useWatch({ control: form.control, name: 'period' });

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit((values) =>
            onApply(values.period === 'CUSTOM' ? values : { ...values, to: '' }),
          )(event);
        }}
        className="grid items-start gap-3 sm:grid-cols-2 lg:max-w-4xl"
        aria-label="Bộ lọc báo cáo mua lại"
      >
        <FormSelect name="period" label="Kỳ báo cáo" options={periodOptions} />
        <FormField
          name="from"
          label="Từ ngày"
          type="date"
          hint={period === 'CUSTOM' ? undefined : 'Chọn ngày đầu tiên của tháng hoặc quý.'}
        />
        {period === 'CUSTOM' && <FormField name="to" label="Đến trước ngày" type="date" />}
        <Button type="submit" className="sm:mt-6 sm:justify-self-start">
          Áp dụng kỳ
        </Button>
      </form>
    </FormProvider>
  );
}

const offerScopeOptions = [
  { value: 'PROGRAM', label: 'Cả chương trình' },
  { value: 'COHORT', label: 'Theo kỳ báo cáo' },
];

export function OfferUsageFilter({
  filters,
  onApply,
}: {
  filters: OfferFilters;
  onApply: (filters: OfferFilters) => void;
}) {
  const form = useForm({ defaultValues: filters, resolver: zodResolver(offerFilterSchema) });

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => {
          void form.handleSubmit(onApply)(event);
        }}
        aria-label="Bộ lọc sử dụng ưu đãi"
        className="grid min-w-0 gap-3"
      >
        <FormField name="programId" label="Mã chương trình" className="min-w-0 flex-1" />
        <FormSelect name="scope" label="Phạm vi lượt nhận" options={offerScopeOptions} />
        <Button type="submit" className="justify-self-start">
          Tra cứu chương trình
        </Button>
      </form>
    </FormProvider>
  );
}
