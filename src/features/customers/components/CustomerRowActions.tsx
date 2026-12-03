import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Lock, MoreHorizontal, Pencil, PowerOff, ShieldCheck, Trash2 } from 'lucide-react';
import { usePermission } from '@/constants/permissions';
import { routes } from '@/constants/routes';
import { Button } from '@/shared/components/ui/Button';
import { DropdownMenu } from '@/shared/components/ui/DropdownMenu';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { AppError } from '@/shared/types/api.types';
import { useDeleteCustomer } from '../hooks/useDeleteCustomer';
import { useUpdateCustomerStatus } from '../hooks/useUpdateCustomerStatus';
import type { AdminCustomer, CustomerStatus } from '../types/customer.types';

interface CustomerRowActionsProps {
  customer: AdminCustomer;
  listSearch: string;
  onEdit: (customer: AdminCustomer) => void;
  onStatusSaved: (customer: AdminCustomer) => void;
  onStatusConflict: (id: string) => void;
}

export function CustomerRowActions({
  customer,
  listSearch,
  onEdit,
  onStatusSaved,
  onStatusConflict,
}: CustomerRowActionsProps) {
  const canWrite = usePermission('customers', 'write');
  const { confirm } = useConfirmDialog();
  const deleteCustomer = useDeleteCustomer();
  const updateStatus = useUpdateCustomerStatus();
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const firstActionRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    firstActionRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        buttonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const isMutating = deleteCustomer.isPending || updateStatus.isPending || refreshing;
  const isDeleted = customer.isDeleted === true;

  const handleStatusChange = async (next: CustomerStatus, label: string) => {
    buttonRef.current?.focus();
    setMenuOpen(false);

    const { writeVersion } = customer;
    if (!canWrite || isDeleted || isMutating || !writeVersion || customer.status === next) {
      return;
    }

    const name = `${customer.firstName} ${customer.lastName ?? ''}`.trim();
    const ok = await confirm({
      title: `${label} customer?`,
      description: [
        `${name ? `${name} (${customer.email})` : customer.email}.`,
        `${formatEnumLabel(customer.status)} → ${formatEnumLabel(next)}.`,
        next === 'ACTIVE'
          ? 'The customer will be able to sign in and shop again.'
          : 'The customer will be unable to sign in until the account is active again.',
      ].join(' '),
      confirmLabel: label,
      variant: next === 'ACTIVE' ? 'default' : 'destructive',
    });

    if (!ok) {
      return;
    }

    try {
      const saved = await updateStatus.mutateAsync({
        id: customer.id,
        body: { status: next, writeVersion },
      });
      onStatusSaved(saved);
    } catch (error) {
      if (error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION') {
        setRefreshing(true);
        try {
          const current = await updateStatus.reloadCustomer(customer.id);
          toast.warning(
            `This customer's status changed. Current server status: ${formatEnumLabel(current.status)}. Review before trying again.`,
          );
        } catch {
          toast.error('This customer changed. Reload the list before trying again.');
        } finally {
          setRefreshing(false);
          onStatusConflict(customer.id);
        }
      } else if (error instanceof AppError) {
        toast.error(
          error.code === 'FORBIDDEN'
            ? 'You do not have permission to change this customer’s status.'
            : error.message || `Failed to ${label.toLowerCase()} customer.`,
        );
      } else {
        toast.error(`Failed to ${label.toLowerCase()} customer.`);
      }
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);

    const ok = await confirm({
      title: 'Soft delete customer?',
      description:
        'The customer profile and linked account will be soft-deleted. They will no longer be able to sign in. Historical orders and reviews are preserved.',
      confirmLabel: 'Delete customer',
      variant: 'destructive',
    });

    if (!ok) {
      return;
    }

    try {
      await deleteCustomer.mutateAsync(customer.id);
      toast.success('Customer deleted.');
    } catch (error) {
      if (error instanceof AppError) {
        switch (error.code) {
          case 'CUSTOMER_NOT_FOUND':
            toast.error('Customer not found.');
            break;
          case 'FORBIDDEN':
            toast.error(error.message || 'You cannot delete this customer.');
            break;
          default:
            toast.error(error.message || 'Failed to delete customer.');
        }
      } else {
        toast.error('Failed to delete customer.');
      }
    }
  };

  return (
    <div
      className="relative flex items-center justify-end gap-2"
      onClick={(event) => event.stopPropagation()}
    >
      {(updateStatus.isPending || refreshing) && (
        <span role="status" className="whitespace-nowrap text-xs">
          {refreshing ? 'Loading current status…' : 'Saving…'}
        </span>
      )}
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon-sm"
        onClick={() => setMenuOpen((value) => !value)}
        aria-label="Row actions"
        aria-expanded={menuOpen}
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>

      <DropdownMenu
        open={menuOpen}
        anchorRef={buttonRef}
        onClose={() => {
          setMenuOpen(false);
          buttonRef.current?.focus();
        }}
      >
        <Link
          ref={firstActionRef}
          to={routes.customers.detail(customer.id)}
          state={{ customerListSearch: listSearch }}
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          onClick={() => setMenuOpen(false)}
        >
          <Eye className="h-4 w-4 text-gray-400" />
          View details
        </Link>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => {
            setMenuOpen(false);
            onEdit(customer);
          }}
          disabled={!canWrite || isDeleted}
          title={canWrite ? undefined : 'Requires Admin role'}
        >
          <Pencil className="h-4 w-4 text-gray-400" />
          Edit profile
        </button>
        <div className="my-1 border-t border-gray-100" />
        {customer.status !== 'ACTIVE' && (
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() =>
              void handleStatusChange(
                'ACTIVE',
                customer.status === 'LOCKED' ? 'Unlock' : 'Activate',
              )
            }
            disabled={!canWrite || isMutating || isDeleted || !customer.writeVersion}
            title={customer.writeVersion ? undefined : 'A current version is required'}
          >
            <ShieldCheck className="h-4 w-4 text-success-500" />
            {customer.status === 'LOCKED' ? 'Unlock' : 'Activate'}
          </button>
        )}
        {customer.status !== 'INACTIVE' && (
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => void handleStatusChange('INACTIVE', 'Deactivate')}
            disabled={!canWrite || isMutating || isDeleted || !customer.writeVersion}
            title={customer.writeVersion ? undefined : 'A current version is required'}
          >
            <PowerOff className="h-4 w-4 text-warning-500" />
            Deactivate
          </button>
        )}
        {customer.status !== 'LOCKED' && (
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => void handleStatusChange('LOCKED', 'Lock')}
            disabled={!canWrite || isMutating || isDeleted || !customer.writeVersion}
            title={customer.writeVersion ? undefined : 'A current version is required'}
          >
            <Lock className="h-4 w-4 text-danger-500" />
            Lock
          </button>
        )}
        <div className="my-1 border-t border-gray-100" />
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-danger-600 hover:bg-danger-50 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => void handleDelete()}
          disabled={!canWrite || isMutating || isDeleted}
          title={isDeleted ? 'Customer is already deleted' : 'Soft delete customer'}
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </button>
      </DropdownMenu>
    </div>
  );
}
