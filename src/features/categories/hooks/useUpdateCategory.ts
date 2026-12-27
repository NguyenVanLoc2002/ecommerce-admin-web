import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { categoryService } from '../services/categoryService';
import type { UpdateCategoryRequest } from '../types/category.types';

export function useUpdateCategory() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateCategoryRequest }) =>
      categoryService.update(id, body),
    onSuccess: async (_data, { id }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categories.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(id) }),
        queryClient.invalidateQueries({ queryKey: ['catalog', 'categories'] }),
      ]);
    },
  });
  return { ...mutation, readCurrent: categoryService.getById };
}
