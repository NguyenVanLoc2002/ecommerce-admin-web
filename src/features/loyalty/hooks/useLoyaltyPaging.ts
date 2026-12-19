import { useSearchParams } from 'react-router-dom';

export function useLoyaltyPaging() {
  const [params, setParams] = useSearchParams();
  const pageText = params.get('page') ?? '0';
  const page = /^\d{1,6}$/.test(pageText) ? Number(pageText) : 0;
  const size = Number(params.get('size'));
  return {
    params,
    page,
    size: [10, 20, 50, 100].includes(size) ? size : 20,
    update(values: Record<string, string | number | undefined>) {
      setParams((current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(values)) {
          if (value == null || value === '') next.delete(key);
          else next.set(key, String(value));
        }
        return next;
      });
    },
  };
}
