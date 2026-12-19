import { useState } from 'react';
import { cn } from '@/shared/utils/cn';
import type { AdminCustomer } from '../types/customer.types';
import { customerName } from './customerDisplay';

export function CustomerAvatar({ customer, className }: { customer: AdminCustomer; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const name = customerName(customer);
  const parts = name.split(/\s+/).filter(Boolean);
  const initials = parts.length > 1
    ? [parts[0].at(0), parts.at(-1)?.at(0)].join('')
    : Array.from(name).slice(0, 2).join('');
  return (
    <span
      aria-hidden
      className={cn('grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-100 text-xs font-bold text-primary-700', className)}
    >
      {customer.avatarUrl && failedSrc !== customer.avatarUrl
        ? <img alt="" className="size-full object-cover" src={customer.avatarUrl} loading="lazy" width={64} height={64}
            onError={() => setFailedSrc(customer.avatarUrl ?? undefined)} />
        : initials.toLocaleUpperCase('vi-VN')}
    </span>
  );
}
