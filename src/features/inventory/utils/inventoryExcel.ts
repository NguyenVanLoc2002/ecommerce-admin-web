import { isAxiosError } from 'axios';
import { AppError } from '@/shared/types/api.types';
import type { AuthUser } from '@/shared/types/auth.types';
import type { InventoryWorkbook } from '../types/inventoryExcel.types';

export function getInventoryExcelActor(user: AuthUser | null) {
  return user?.email ?? user?.id?.toString() ?? null;
}

export function isInventoryExcelForbidden(error: unknown) {
  return (
    (error instanceof AppError && error.code === 'FORBIDDEN') ||
    (isAxiosError(error) && error.response?.status === 403)
  );
}

export function saveInventoryWorkbook({ blob, filename }: InventoryWorkbook) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to begin reading the object URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
