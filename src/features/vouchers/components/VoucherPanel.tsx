import type { ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

export function VoucherPanel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4 sm:p-5', className)}>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function VoucherFacts({ entries }: { entries: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {entries.map(([label, value]) => (
        <div className="grid min-w-0 gap-1 py-2.5" key={label}>
          <dt className="text-xs font-medium text-muted">{label}</dt>
          <dd className="break-words [overflow-wrap:anywhere] font-medium text-ink">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
