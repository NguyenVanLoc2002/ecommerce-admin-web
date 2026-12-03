import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { Select } from '@/shared/components/ui/Select';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { AppError } from '@/shared/types/api.types';
import type { EntityStatus } from '@/shared/types/enums';

interface QuickEditRecord {
  name: string;
  status: EntityStatus;
  sortOrder?: number | null;
  writeVersion?: string;
}

export interface QuickEditChange {
  writeVersion: string;
  status?: EntityStatus;
  sortOrder?: number;
}

interface QuickEditPreviewProps {
  record: QuickEditRecord;
  resource: 'brand' | 'category';
  onSave: (change: QuickEditChange) => Promise<void>;
  onReadCurrent: () => Promise<QuickEditRecord>;
  onCancelAfterConflict?: () => void;
}

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

export function QuickEditPreview(props: QuickEditPreviewProps) {
  const { resource, record, onSave, onReadCurrent, onCancelAfterConflict } = props;
  const [snapshot, setSnapshot] = useState(record);
  const { name, status, writeVersion } = snapshot;
  const sortOrder = resource === 'category' ? snapshot.sortOrder : undefined;
  const [open, setOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<EntityStatus>(status);
  const [draftOrder, setDraftOrder] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const hadConflict = useRef(false);
  const busy = saving || refreshing;
  const statusField = useRef<HTMLSelectElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!open) return;
    if (reviewing) reviewHeading.current?.focus();
    else statusField.current?.focus();
  }, [open, reviewing]);

  const order = Number(draftOrder);
  const orderSet = draftOrder.trim() !== '';
  const orderValid =
    !orderSet || (Number.isInteger(order) && order >= -2147483648 && order <= 2147483647);
  const changesStatus = status !== draftStatus;
  const changesOrder = sortOrder !== undefined && orderSet && orderValid && order !== sortOrder;
  const canReview = orderValid && (changesStatus || changesOrder);

  function openPreview() {
    setSnapshot(record);
    setDraftStatus(record.status);
    setDraftOrder(resource === 'category' ? (record.sortOrder?.toString() ?? '') : '');
    setReviewing(false);
    hadConflict.current = false;
    setNeedsRefresh(false);
    setErrorMessage('');
    setOpen(true);
  }

  const close = () => {
    if (busy) return;
    setOpen(false);
    if (hadConflict.current) onCancelAfterConflict?.();
  };

  async function loadCurrent() {
    setRefreshing(true);
    try {
      const current = await onReadCurrent();
      setSnapshot(current);
      if (!changesStatus) setDraftStatus(current.status);
      if (!changesOrder) setDraftOrder(current.sortOrder?.toString() ?? '');
      setNeedsRefresh(false);
      setReviewing(false);
      setErrorMessage(
        'This record changed. Review the current values and confirm your changes again.',
      );
    } catch {
      setErrorMessage('This record changed. Could not load the latest values.');
    } finally {
      setRefreshing(false);
    }
  }

  async function save() {
    if (busy || needsRefresh || !writeVersion || !canReview) return;
    setSaving(true);
    setErrorMessage('');
    try {
      await onSave({
        writeVersion,
        ...(changesStatus && { status: draftStatus }),
        ...(changesOrder && { sortOrder: order }),
      });
      setOpen(false);
    } catch (error) {
      if (error instanceof AppError && error.code === 'CONCURRENT_MODIFICATION') {
        hadConflict.current = true;
        setNeedsRefresh(true);
        await loadCurrent();
      } else {
        setErrorMessage(error instanceof AppError ? error.message : 'Could not save the changes.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Quick edit ${record.name}`}
        title="Quick edit"
        onClick={openPreview}
      >
        <Pencil className="h-4 w-4" aria-hidden />
      </Button>
      <Modal
        open={open}
        onClose={close}
        title={`Quick edit ${name}`}
        description={
          writeVersion
            ? 'Review changes before saving.'
            : 'Saving is unavailable until the server supplies a current version.'
        }
        size="sm"
        footer={
          reviewing ? (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => setReviewing(false)}>
                Back
              </Button>
              <Button
                isLoading={saving}
                disabled={!writeVersion || needsRefresh || busy}
                onClick={() => void save()}
              >
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" disabled={busy} onClick={close}>
                Cancel
              </Button>
              <Button
                disabled={!canReview || busy || needsRefresh}
                onClick={() => setReviewing(true)}
              >
                Review changes
              </Button>
            </>
          )
        }
      >
        {errorMessage && (
          <div className="mb-3 space-y-2 text-sm">
            <p role="alert">{errorMessage}</p>
            {needsRefresh ? (
              <Button
                variant="secondary"
                isLoading={refreshing}
                disabled={busy}
                onClick={() => void loadCurrent()}
              >
                Reload latest values
              </Button>
            ) : (
              <p>
                Current server status: {formatEnumLabel(status)}.
                {resource === 'category' && ` Current sort order: ${sortOrder ?? 'Not set'}.`}
              </p>
            )}
          </div>
        )}
        {reviewing ? (
          <div className="space-y-3 text-sm">
            <h3 ref={reviewHeading} tabIndex={-1} className="font-medium">
              Proposed changes
            </h3>
            {changesStatus && (
              <p>
                Status: {formatEnumLabel(status)} → {formatEnumLabel(draftStatus)}
              </p>
            )}
            {changesOrder && (
              <p>
                Sort order: {sortOrder ?? 'Not set'} → {order}
              </p>
            )}
            {resource === 'category' && changesStatus && (
              <p>
                Changing visibility can affect how customers browse this category and reach its
                child categories.
              </p>
            )}
            {changesOrder && (
              <p>
                Changing sort order can move this category among its siblings. Its parent stays the
                same.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <label className="block space-y-1">
              <span>Status</span>
              <Select
                ref={statusField}
                options={STATUS_OPTIONS}
                value={draftStatus}
                onChange={(event) =>
                  setDraftStatus(event.target.value === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE')
                }
              />
            </label>
            {sortOrder !== undefined && (
              <label className="block space-y-1">
                <span>Sort order</span>
                <Input
                  type="number"
                  step="1"
                  value={draftOrder}
                  placeholder={sortOrder == null ? 'Not set' : String(sortOrder)}
                  onChange={(event) => setDraftOrder(event.target.value)}
                  aria-invalid={!orderValid}
                />
                <span className="text-xs text-gray-500">
                  Leave blank to keep the current order.
                </span>
              </label>
            )}
            {!orderValid && (
              <p role="alert">Enter a whole number from −2147483648 to 2147483647.</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
