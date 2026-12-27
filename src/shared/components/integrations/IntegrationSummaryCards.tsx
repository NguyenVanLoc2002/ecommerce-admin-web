import { cn } from '@/shared/utils/cn';

export interface IntegrationSummaryCardItem {
  label: string;
  value: string;
  hint: string;
}

interface IntegrationSummaryCardsProps {
  items: IntegrationSummaryCardItem[];
  className?: string;
}

export function IntegrationSummaryCards({ items, className }: IntegrationSummaryCardsProps) {
  return (
    <div className={cn('grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4', className)}>
      {items.map((item) => (
        <section
          key={item.label}
          className="min-w-0 rounded-xl border border-gray-200 bg-white p-3 sm:px-5 sm:py-4"
        >
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            {item.label}
          </p>
          <p className="mt-1 text-xl sm:mt-3 sm:text-2xl font-semibold text-gray-900">
            {item.value}
          </p>
          <p className="mt-1 text-xs sm:mt-2 sm:text-sm text-gray-500">{item.hint}</p>
        </section>
      ))}
    </div>
  );
}
