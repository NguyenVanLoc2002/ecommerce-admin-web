import { useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { useWarehousePickupSource } from '../hooks/useWarehousePickupSource';
import type { Warehouse } from '../types/inventory.types';
import { warehouseFormDefaults } from '../utils/warehousePickup';

export function WarehousePickupCopy({
  warehouseId,
  disabled,
  onApply,
}: {
  warehouseId?: string;
  disabled: boolean;
  onApply: (source: Warehouse, keepContact: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [keepContact, setKeepContact] = useState(true);
  const [applying, setApplying] = useState(false);
  const [feedback, setFeedback] = useState('');
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const { sources, source } = useWarehousePickupSource(open, sourceId);
  const options = (sources.data ?? []).filter(({ id }) => id !== warehouseId);
  const preview =
    source.isSuccess && source.data.status === 'ACTIVE' && !source.data.isDeleted
      ? source.data
      : null;
  const snapshot = preview && warehouseFormDefaults(preview);

  async function applySnapshot() {
    if (!preview || applying || disabled) return;
    setApplying(true);
    setFeedback('');
    try {
      const latest = await source.refetch({ cancelRefetch: false });
      if (latest.isError || latest.data?.status !== 'ACTIVE' || latest.data.isDeleted) {
        setFeedback('This source is unavailable. Choose another active warehouse or retry.');
      } else if (latest.data.updatedAt !== preview.updatedAt) {
        setFeedback('The source changed. Review the updated fields before applying.');
      } else if (!disabledRef.current) {
        onApply(latest.data, keepContact);
        setFeedback(
          'Pickup fields copied into this form. Save the warehouse to keep the snapshot.',
        );
        setOpen(false);
      }
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <Button
        type="button"
        variant="secondary"
        aria-expanded={open}
        disabled={disabled || applying}
        onClick={() => {
          setFeedback('');
          setOpen(!open);
        }}
      >
        Copy pickup from another warehouse
      </Button>
      {feedback && (
        <p role="status" className="text-sm text-gray-700">
          {feedback}
        </p>
      )}
      {open && (
        <fieldset
          disabled={disabled || applying}
          aria-label="Copy pickup profile"
          className="min-w-0 space-y-3 rounded-md border p-4"
        >
          <label className="block text-sm">
            Source warehouse
            <Select
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
                setFeedback('');
              }}
              placeholder="Select an active warehouse"
              options={options.map(({ id, name, code }) => ({
                value: id,
                label: `${name} (${code})`,
              }))}
              disabled={!sources.isSuccess}
            />
          </label>
          {(sources.isLoading || source.isLoading) && (
            <p role="status">Loading warehouse pickup information…</p>
          )}
          {sources.isSuccess && options.length === 0 && (
            <p role="status">No other active warehouses are available.</p>
          )}
          {sources.isError && (
            <>
              <p role="alert">Unable to load warehouses.</p>
              <Button type="button" variant="secondary" onClick={() => void sources.refetch()}>
                Retry warehouse list
              </Button>
            </>
          )}
          {(source.isError || (source.isSuccess && !preview)) && (
            <>
              <p role="alert">This source is unavailable or inactive. Choose another warehouse.</p>
              {source.isError && (
                <Button type="button" variant="secondary" onClick={() => void source.refetch()}>
                  Retry source
                </Button>
              )}
            </>
          )}
          {snapshot && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={keepContact}
                  onChange={(event) => setKeepContact(event.target.checked)}
                />
                Keep this warehouse’s contact name and phone
              </label>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 break-words text-sm">
                <dt>Pickup address</dt>
                <dd>{snapshot.pickupAddress || 'Cleared'}</dd>
                <dt>Short address</dt>
                <dd>{snapshot.pickupShortAddress || 'Cleared'}</dd>
                <dt>Pin</dt>
                <dd>
                  {snapshot.pickupLat
                    ? `${snapshot.pickupLat}, ${snapshot.pickupLng} (confirm after copying)`
                    : 'Cleared · source has no pin'}
                </dd>
                <dt>Contact name</dt>
                <dd>{keepContact ? 'Kept' : snapshot.pickupContactName || 'Cleared'}</dd>
                <dt>Contact phone</dt>
                <dd>{keepContact ? 'Kept' : snapshot.pickupContactPhone || 'Cleared'}</dd>
              </dl>
              <Button
                type="button"
                variant="secondary"
                isLoading={applying}
                onClick={() => void applySnapshot()}
              >
                Apply snapshot
              </Button>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
