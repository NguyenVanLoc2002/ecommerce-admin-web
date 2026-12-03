import { isAxiosError } from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { AppError } from '@/shared/types/api.types';
import { getPhase3AdminErrorMessage } from '@/shared/utils/adminPhase3Errors';

export function isStockTransactionOutcomeUnknown(error: unknown) {
  return (
    (isAxiosError(error) && (!error.response || error.response.status >= 500)) ||
    (error instanceof AppError && error.code === 'INTERNAL_SERVER_ERROR')
  );
}

export function setStockFormError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fallback: string,
) {
  if (isStockTransactionOutcomeUnknown(error)) {
    setError('root.server', {
      message:
        'Could not confirm the transaction. Check stock and movements before submitting again.',
    });
    return;
  }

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
