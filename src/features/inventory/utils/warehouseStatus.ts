import type { Warehouse } from '../types/inventory.types';

export function warehouseStatusLabel(status: Warehouse['status']) {
  if (status === 'ACTIVE') return 'Đang hoạt động';
  if (status === 'INACTIVE') return 'Ngừng hoạt động';
  return 'Không rõ trạng thái';
}
