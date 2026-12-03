import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { Select } from '@/shared/components/ui/Select';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { EntityStatus } from '@/shared/types/enums';

type QuickEditPreviewProps = {
  name: string;
  status: EntityStatus;
} & ({ resource: 'brand' } | { resource: 'category'; sortOrder: number | null });

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

export function QuickEditPreview(props: QuickEditPreviewProps) {
  const { name, status } = props;
  const sortOrder = props.resource === 'category' ? props.sortOrder : undefined;
  const [open, setOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string>(status);
  const [draftOrder, setDraftOrder] = useState('');
  const [reviewing, setReviewing] = useState(false);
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
    setDraftStatus(status);
    setDraftOrder(sortOrder?.toString() ?? '');
    setReviewing(false);
    setOpen(true);
  }

  const close = () => setOpen(false);

  return (
    <>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Quick edit ${name}`}
        title="Quick edit preview"
        onClick={openPreview}
      >
        <Pencil className="h-4 w-4" aria-hidden />
      </Button>
      <Modal
        open={open}
        onClose={close}
        title={`Quick edit ${name}`}
        description="Preview changes from this list. Saving requires a version check that the API does not yet support."
        size="sm"
        footer={
          reviewing ? (
            <>
              <Button variant="secondary" onClick={() => setReviewing(false)}>
                Back
              </Button>
              <Button disabled>Save changes</Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button disabled={!canReview} onClick={() => setReviewing(true)}>
                Review changes
              </Button>
            </>
          )
        }
      >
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
            {props.resource === 'category' && changesStatus && (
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
                onChange={(event) => setDraftStatus(event.target.value)}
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
