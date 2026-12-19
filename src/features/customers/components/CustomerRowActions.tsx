import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, LoaderCircle, Lock, MoreHorizontal, Pencil, PowerOff, ShieldCheck, Trash2 } from 'lucide-react';
import { routes } from '@/constants/routes';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useDeleteCustomer } from '../hooks/useDeleteCustomer';
import { useUpdateCustomerStatus } from '../hooks/useUpdateCustomerStatus';
import type { AdminCustomer, CustomerStatus } from '../types/customer.types';
import { customerName } from './customerDisplay';
import { customerStatusLabels } from './customerDisplay';

interface CustomerRowActionsProps {
  customer: AdminCustomer;
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
  listSearch: string;
  placement?: 'row' | 'detail';
  onEdit: (customer: AdminCustomer) => void;
  onStatusSaved: (customer: AdminCustomer) => void;
  onStatusConflict: (id: string) => void;
}

const itemClass = 'flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-50';

export function CustomerRowActions({
  customer, canWrite, recheckWrite, listSearch, placement = 'row', onEdit, onStatusSaved, onStatusConflict,
}: CustomerRowActionsProps) {
  const { confirm } = useConfirmDialog();
  const deleteCustomer = useDeleteCustomer();
  const updateStatus = useUpdateCustomerStatus();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyStage, setBusyStage] = useState<'saving' | 'refreshing'>();
  const held = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const isDeleted = customer.isDeleted === true;
  const canMutate = canWrite && !busyStage && !isDeleted;
  const statusDisabled = !canMutate || !customer.writeVersion;
  const statusTitle = customer.writeVersion ? undefined : 'Cần tải phiên bản trạng thái hiện tại';
  const name = customerName(customer);

  function closeMenu() {
    buttonRef.current?.focus({ preventScroll: true });
    setMenuOpen(false);
  }

  const handleStatusChange = async (next: CustomerStatus, label: string) => {
    const { writeVersion } = customer;
    if (!canMutate || held.current || !writeVersion || customer.status === next) return;
    held.current = true;
    closeMenu();

    try {
      const ok = await confirm({
        title: `${label} tài khoản?`,
        description: [
          `${name} (${customer.email}).`,
          `${customerStatusLabels[customer.status]} → ${customerStatusLabels[next]}.`,
          next === 'ACTIVE'
            ? 'Khách hàng có thể đăng nhập và mua sắm trở lại.'
            : 'Khách hàng không thể đăng nhập cho đến khi được kích hoạt lại.',
        ].join(' '),
        confirmLabel: label,
        variant: next === 'ACTIVE' ? 'default' : 'destructive',
      });
      if (!ok) return;
      setBusyStage('saving');
      if (!await recheckWrite()) {
        toast.error('Không xác minh được quyền thay đổi trạng thái khách hàng.');
        return;
      }
      const saved = await updateStatus.mutateAsync({
        id: customer.id, body: { status: next, writeVersion },
      });
      onStatusSaved(saved);
      if (placement === 'detail') toast.success(`Trạng thái tài khoản: ${customerStatusLabels[saved.status]}.`);
    } catch (error) {
      if (error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION') {
        setBusyStage('refreshing');
        try {
          const current = await updateStatus.reloadCustomer(customer.id);
          toast.warning(`Trạng thái trên hệ thống đã đổi thành “${customerStatusLabels[current.status]}”. Kiểm tra trước khi thao tác lại.`);
        } catch {
          toast.error('Hồ sơ đã thay đổi. Tải lại dữ liệu trước khi thử lại.');
        } finally {
          onStatusConflict(customer.id);
        }
      } else if (error instanceof AppError && error.code === 'FORBIDDEN') {
        toast.error('Bạn không có quyền thay đổi trạng thái khách hàng.');
      } else {
        toast.error('Không lưu được trạng thái khách hàng.');
      }
    } finally {
      held.current = false;
      setBusyStage(undefined);
    }
  };

  const handleDelete = async () => {
    if (!canMutate || held.current) return;
    held.current = true;
    closeMenu();
    try {
      const ok = await confirm({
        title: 'Xóa mềm hồ sơ khách hàng?',
        description: `${name} (${customer.email}) sẽ không còn đăng nhập được. Đơn hàng và đánh giá cũ vẫn được giữ nguyên.`,
        confirmLabel: 'Xóa mềm',
        variant: 'destructive',
      });
      if (!ok) return;
      setBusyStage('saving');
      if (!await recheckWrite()) {
        toast.error('Không xác minh được quyền xóa khách hàng.');
        return;
      }
      await deleteCustomer.mutateAsync(customer.id);
      toast.success('Đã xóa mềm hồ sơ khách hàng.');
    } catch (error) {
      if (error instanceof AppError && error.code === 'FORBIDDEN') {
        toast.error('Bạn không có quyền xóa hồ sơ này.');
      } else if (error instanceof AppError && error.code === 'CUSTOMER_NOT_FOUND') {
        toast.error('Không tìm thấy hồ sơ khách hàng.');
      } else {
        toast.error('Không xóa được hồ sơ khách hàng.');
      }
    } finally {
      held.current = false;
      setBusyStage(undefined);
    }
  };

  return (
    <div className="relative flex items-center justify-end" onClick={(event) => event.stopPropagation()}>
      {busyStage && <span className="sr-only" role="status">{busyStage === 'refreshing' ? 'Đang tải trạng thái hiện tại…' : 'Đang lưu…'}</span>}
      <Button ref={buttonRef} variant="ghost" size="icon-sm" type="button"
        onClick={() => setMenuOpen((value) => !value)}
        aria-label="Thao tác khách hàng" aria-haspopup="menu" aria-expanded={menuOpen}>
        {busyStage ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <MoreHorizontal className="size-4" aria-hidden />}
      </Button>
      <DropdownMenu open={menuOpen} anchorRef={buttonRef} onClose={closeMenu} width={210}>
        {placement === 'row' && (
          <Link to={routes.customers.detail(customer.id)}
            state={{ customerListSearch: listSearch }} className={itemClass} onClick={() => setMenuOpen(false)}>
            <Eye className="size-4 text-gray-500" aria-hidden />
            Xem chi tiết
          </Link>
        )}
        {placement === 'row' && canWrite && !isDeleted && (
          <button type="button" className={itemClass} disabled={!!busyStage}
            onClick={() => { closeMenu(); onEdit(customer); }}>
            <Pencil className="size-4 text-gray-500" aria-hidden /> Sửa hồ sơ
          </button>
        )}
        {placement === 'row' && canWrite && !isDeleted && <div className="my-1 border-t border-line" />}
        {canWrite && !isDeleted && customer.status !== 'ACTIVE' && (
          <button type="button" className={itemClass} disabled={statusDisabled} title={statusTitle}
            onClick={() => void handleStatusChange('ACTIVE', customer.status === 'LOCKED' ? 'Mở khóa' : 'Kích hoạt')}>
            <ShieldCheck className="size-4 text-success-600" aria-hidden />
            {customer.status === 'LOCKED' ? 'Mở khóa' : 'Kích hoạt'}
          </button>
        )}
        {canWrite && !isDeleted && customer.status !== 'INACTIVE' && (
          <button type="button" className={itemClass} disabled={statusDisabled} title={statusTitle}
            onClick={() => void handleStatusChange('INACTIVE', 'Ngừng hoạt động')}>
            <PowerOff className="size-4 text-warning-600" aria-hidden /> Ngừng hoạt động
          </button>
        )}
        {canWrite && !isDeleted && customer.status !== 'LOCKED' && (
          <button type="button" className={itemClass} disabled={statusDisabled} title={statusTitle}
            onClick={() => void handleStatusChange('LOCKED', 'Khóa')}>
            <Lock className="size-4 text-danger-600" aria-hidden /> Khóa
          </button>
        )}
        {canWrite && !isDeleted && <div className="my-1 border-t border-line" />}
        {canWrite && !isDeleted && (
          <button type="button" className={`${itemClass} !text-danger-700 hover:!bg-danger-50`} disabled={!canMutate}
            onClick={() => void handleDelete()}>
            <Trash2 className="size-4" aria-hidden /> Xóa mềm
          </button>
        )}
      </DropdownMenu>
    </div>
  );
}
