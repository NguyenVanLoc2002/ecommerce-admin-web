import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { brandService } from '../services/brandService';
import type { UpdateBrandRequest } from '../types/brand.types';

export function useUpdateBrand() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateBrandRequest }) =>
      brandService.update(id, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.brands.lists() }),
        queryClient.invalidateQueries({ queryKey: ['catalog', 'brands'] }),
      ]);
    },
  });
  return { ...mutation, readCurrent: brandService.getById };
}
