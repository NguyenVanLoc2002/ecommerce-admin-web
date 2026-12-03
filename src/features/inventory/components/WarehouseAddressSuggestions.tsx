import { useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { useWarehouseAddressCatalog } from '../hooks/useWarehouseAddressCatalog';

function normalizeSearch(text: string) {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd');
}

export function WarehouseAddressSuggestions({
  disabled,
  onApply,
}: {
  disabled: boolean;
  onApply: (address: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [street, setStreet] = useState('');
  const [provinceCode, setProvinceCode] = useState('');
  const [wardCode, setWardCode] = useState('');
  const [search, setSearch] = useState('');
  const { provinces, wards } = useWarehouseAddressCatalog(open, provinceCode);
  const province = provinces.data?.find(({ code }) => code === provinceCode);
  const matches = (wards.data ?? []).filter(({ name, code }) =>
    normalizeSearch(`${name} ${code}`).includes(normalizeSearch(search)),
  );
  const ward = matches.find(({ code }) => code === wardCode);

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="secondary"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        Suggest address from province and ward
      </Button>
      {open && (
        <fieldset
          disabled={disabled}
          aria-label="Address suggestions"
          className="min-w-0 space-y-3 rounded-md border p-4"
        >
          <p className="text-sm text-gray-600">
            Use the administrative catalog to fill in the address. Enter and confirm the pin
            separately.
          </p>
          <label className="block text-sm">
            Street and number
            <Input
              value={street}
              maxLength={255}
              onChange={(event) => setStreet(event.target.value)}
            />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-sm">
              Province or city
              <Select
                value={provinceCode}
                onChange={(event) => {
                  setProvinceCode(event.target.value);
                  setWardCode('');
                  setSearch('');
                }}
                placeholder="Select a province"
                options={(provinces.data ?? []).map(({ code, name }) => ({
                  value: code,
                  label: `${name} (${code})`,
                }))}
                disabled={!provinces.isSuccess}
              />
            </label>
            {province && wards.isSuccess && (
              <>
                <label className="block text-sm">
                  Find a ward by name or code
                  <Input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setWardCode('');
                    }}
                  />
                </label>
                <label className="block text-sm">
                  Ward or commune
                  <Select
                    value={wardCode}
                    onChange={(event) => setWardCode(event.target.value)}
                    placeholder="Select a ward"
                    options={matches.map(({ code, name }) => ({
                      value: code,
                      label: `${name} · ${province.name} (${code})`,
                    }))}
                    disabled={matches.length === 0}
                  />
                </label>
              </>
            )}
          </div>
          {(provinces.isLoading || (province && wards.isLoading)) && (
            <p role="status">Loading address suggestions…</p>
          )}
          {provinces.isSuccess && provinces.data.length === 0 && (
            <p role="status">No provinces available. Enter the pickup address manually.</p>
          )}
          {province && wards.isSuccess && matches.length === 0 && (
            <p role="status">
              No matching wards. Adjust your search or enter the address manually.
            </p>
          )}
          {(provinces.isError || (province && wards.isError)) && (
            <div className="space-y-2">
              <p role="alert">
                Address suggestions could not be loaded. Retry or enter the address manually.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void (provinces.isError ? provinces.refetch() : wards.refetch())}
              >
                Retry suggestions
              </Button>
            </div>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={!street.trim() || !province || !ward}
            onClick={() => {
              if (province && ward && street.trim()) {
                onApply(`${street.trim()}, ${ward.name}, ${province.name}`);
                setOpen(false);
              }
            }}
          >
            Use suggested address
          </Button>
        </fieldset>
      )}
    </div>
  );
}
