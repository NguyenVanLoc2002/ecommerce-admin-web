import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { isAxiosError } from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { AppError } from '@/shared/types/api.types';
import { getPhase3AdminErrorMessage } from '@/shared/utils/adminPhase3Errors';

export function isStockTransactionOutcomeUnknown(error: unknown) {
  return (
    (isAxiosError(error) && (!error.response || error.response.status >= 500)) ||
    (error instanceof AppError && ['INTERNAL_SERVER_ERROR', 'STOCK_RESULT_UNCONFIRMED', 'IDEMPOTENCY_REQUEST_IN_PROGRESS', 'IDEMPOTENCY_REPLAY_NOT_AVAILABLE', 'IDEMPOTENCY_KEY_CONFLICT'].includes(error.code))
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
        'Chưa xác định kết quả giao dịch. Không gửi một giao dịch mới; kiểm tra lại đúng yêu cầu này hoặc đối chiếu lịch sử biến động.',
    });
    return;
  }

  if (error instanceof AppError) {
    for (const { field, message } of error.fieldErrors ?? []) {
      setError(field as Path<T>, { message: getAdminFieldErrorMessage(message) });
    }

    if (error.code === 'INVENTORY_NOT_ENOUGH') {
      setError('quantity' as Path<T>, { message: getAdminErrorMessage(error, 'Số lượng chưa hợp lệ. Vui lòng kiểm tra lại.') });
    }

    setError('root.server', { message: getPhase3AdminErrorMessage(error, fallback) });
    return;
  }

  setError('root.server', { message: fallback });
}
