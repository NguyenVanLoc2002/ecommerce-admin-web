import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { AppError } from '@/shared/types/api.types';
import { getPhase3AdminErrorMessage } from '@/shared/utils/adminPhase3Errors';

export function setStockFormError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fallback: string,
) {
  if (error instanceof AppError) {
    for (const { field, message } of error.fieldErrors ?? []) {
      setError(field as Path<T>, { message });
    }

    if (error.code === 'INVENTORY_NOT_ENOUGH') {
      setError('quantity' as Path<T>, { message: error.message });
    }

    setError('root.server', { message: getPhase3AdminErrorMessage(error, fallback) });
    return;
  }

  setError('root.server', { message: fallback });
}
