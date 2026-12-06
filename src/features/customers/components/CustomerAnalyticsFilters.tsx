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
  { value: '', label: 'All groups' },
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
        aria-label="Segment filters"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormSelect name="segment" label="Group" options={segmentOptions} />
          <FormField name="lastPurchaseFrom" label="Last purchase from" type="date" />
          <FormField name="lastPurchaseTo" label="Last purchase before" type="date" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField name="minSuccessfulPurchases" label="Minimum successful orders" />
          <FormField name="maxSuccessfulPurchases" label="Maximum successful orders" />
          <FormField name="minNetCollected" label="Minimum net spend (VND)" />
          <FormField name="maxNetCollected" label="Maximum net spend (VND)" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Apply filters</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              form.reset();
              onReset();
            }}
          >
            Clear filters
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

const periodOptions = [
  { value: 'MONTH', label: 'Month' },
  { value: 'QUARTER', label: 'Quarter' },
  { value: 'CUSTOM', label: 'Custom dates' },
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
        className="grid items-start gap-3 sm:grid-cols-2 lg:max-w-4xl lg:grid-cols-4"
        aria-label="Repeat purchase filters"
      >
        <FormSelect name="period" label="Reporting period" options={periodOptions} />
        <FormField
          name="from"
          label="Cohort start"
          type="date"
          hint={period === 'CUSTOM' ? undefined : 'Use the first day of the month or quarter.'}
        />
        {period === 'CUSTOM' && <FormField name="to" label="Cohort end (exclusive)" type="date" />}
        <Button type="submit" className="sm:mt-6 sm:justify-self-start">
          Apply period
        </Button>
      </form>
    </FormProvider>
  );
}

const offerScopeOptions = [
  { value: 'PROGRAM', label: 'Entire program' },
  { value: 'COHORT', label: 'Selected reporting period' },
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
        aria-label="Offer usage filters"
        className="flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-start"
      >
        <FormField name="programId" label="Offer program ID" className="min-w-0 flex-1" />
        <FormSelect name="scope" label="Offer receipt scope" options={offerScopeOptions} />
        <Button type="submit" className="sm:mt-6">
          Check program
        </Button>
      </form>
    </FormProvider>
  );
}
