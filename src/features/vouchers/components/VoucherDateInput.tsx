import { forwardRef, useId, useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { formatVoucherDay, parseVoucherDay } from '../lib/voucherModel';

interface VoucherDateInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  issue?: string;
  required?: boolean;
}

export const VoucherDateInput = forwardRef<HTMLInputElement, VoucherDateInputProps>(
  ({ label, value, onChange, onBlur, issue, required }, ref) => {
    const id = useId();
    const calendar = useRef<HTMLInputElement>(null);
    return (
      <div className="min-w-0 space-y-1.5">
        <label htmlFor={id} className="block text-sm font-medium text-gray-700">
          {label}{required && <span className="ml-0.5 text-danger-500">*</span>}
        </label>
        <div className="relative flex gap-1">
          <div className="min-w-0 flex-1">
            <Input id={id} ref={ref} value={value ?? ''} onChange={(event) => onChange(event.target.value)}
              onBlur={onBlur} placeholder="dd/mm/yyyy" inputMode="numeric" aria-required={required || undefined}
              error={Boolean(issue)} aria-describedby={issue ? `${id}-error` : undefined} />
          </div>
          <input type="date" ref={calendar} aria-hidden="true" tabIndex={-1}
            value={parseVoucherDay(value ?? '') ?? ''} onChange={(event) => onChange(formatVoucherDay(event.target.value))}
            className="pointer-events-none absolute inset-y-0 right-0 w-8 opacity-0" />
          <Button type="button" variant="secondary" size="icon-sm" className="self-center shrink-0"
            aria-label={`Mở lịch: ${label}`} onClick={() => calendar.current?.showPicker?.()}>
            <CalendarDays className="size-4" aria-hidden />
          </Button>
        </div>
        {issue && <p id={`${id}-error`} className="text-xs text-danger-700">{issue}</p>}
      </div>
    );
  },
);
VoucherDateInput.displayName = 'VoucherDateInput';
