import { useId, useRef, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import type { PromotionFormValues } from '../schemas/promotionSchema';
import { vietnamInputToWire, wireToVietnamInput } from '../lib/promotionPresentation';

type DateName = 'startDate' | 'endDate';

export function MarketingDateParts({
  field, label, message,
}: {
  field: { name: string; value: string; onChange: (value: string) => void; onBlur: () => void; ref: (instance: HTMLInputElement | null) => void };
  label: string;
  message?: string;
}) {
  const id = useId();
  const dateRef = useRef<HTMLInputElement>(null);
  const [parts, setParts] = useState(() => wireToVietnamInput(field.value));
  function update(next: typeof parts) {
    setParts(next);
    // Preserve untouched original seconds until this date is actually edited.
    field.onChange(vietnamInputToWire(next.date, next.time));
  }

  const calendarValue = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(parts.date);
  const isoDate = calendarValue ? `${calendarValue[3]}-${calendarValue[2]}-${calendarValue[1]}` : '';

  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="text-sm font-medium text-gray-700">{label} <span className="text-danger-500">*</span></legend>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
        <div className="relative flex min-w-0 gap-1">
          <div className="min-w-0 flex-1">
            <Input ref={field.ref} name={field.name} aria-label={`${label}: ngày`} aria-required
              aria-describedby={message ? id : undefined} error={Boolean(message)} placeholder="dd/mm/yyyy"
              value={parts.date} onBlur={field.onBlur}
              onChange={(event) => update({ ...parts, date: event.target.value })} />
          </div>
          <input ref={dateRef} type="date" tabIndex={-1} aria-hidden="true" value={isoDate}
            onChange={(event) => {
              const [year, month, day] = event.target.value.split('-');
              if (year && month && day) update({ ...parts, date: `${day}/${month}/${year}` });
            }}
            className="pointer-events-none absolute inset-y-0 right-0 w-8 opacity-0" />
          <Button type="button" size="icon-sm" variant="secondary" className="self-center"
            onClick={() => dateRef.current?.showPicker?.()} aria-label={`Mở lịch: ${label}`}>
            <CalendarDays className="h-4 w-4" />
          </Button>
        </div>
        <Input placeholder="HH:mm" aria-required error={Boolean(message)}
          aria-label={`${label}: giờ`} aria-describedby={message ? id : undefined}
          value={parts.time} onBlur={field.onBlur} onChange={(event) => update({ ...parts, time: event.target.value })} />
      </div>
      {message && <p id={id} className="text-xs text-danger-700">{message}</p>}
    </fieldset>
  );
}

export function PromotionDateField({ name, label }: { name: DateName; label: string }) {
  const { control } = useFormContext<PromotionFormValues>();
  return <Controller name={name} control={control} render={({ field, fieldState }) => (
    <MarketingDateParts field={field} message={fieldState.error?.message} label={label} />
  )} />;
}
