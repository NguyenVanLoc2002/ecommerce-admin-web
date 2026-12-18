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
        Gợi ý địa chỉ theo tỉnh và phường/xã
      </Button>
      {open && (
        <fieldset
          disabled={disabled}
          aria-label="Gợi ý địa chỉ"
          className="min-w-0 space-y-3 rounded-md border p-4"
        >
          <p className="text-sm text-gray-600">
            Chọn từ danh mục hành chính để điền địa chỉ. Nhập và xác nhận tọa độ riêng.
          </p>
          <label className="block text-sm">
            Số nhà và tên đường
            <Input
              value={street}
              maxLength={255}
              onChange={(event) => setStreet(event.target.value)}
            />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-sm">
              Tỉnh/thành phố
              <Select
                value={provinceCode}
                onChange={(event) => {
                  setProvinceCode(event.target.value);
                  setWardCode('');
                  setSearch('');
                }}
                placeholder="Chọn tỉnh/thành phố"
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
                  Tìm phường/xã theo tên hoặc mã
                  <Input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setWardCode('');
                    }}
                  />
                </label>
                <label className="block text-sm">
                  Phường/xã
                  <Select
                    value={wardCode}
                    onChange={(event) => setWardCode(event.target.value)}
                    placeholder="Chọn phường/xã"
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
            <p role="status">Đang tải gợi ý địa chỉ…</p>
          )}
          {provinces.isSuccess && provinces.data.length === 0 && (
            <p role="status">Không có dữ liệu tỉnh/thành phố. Hãy nhập địa chỉ lấy hàng thủ công.</p>
          )}
          {province && wards.isSuccess && matches.length === 0 && (
            <p role="status">
              Không có phường/xã phù hợp. Hãy đổi từ khóa hoặc nhập địa chỉ thủ công.
            </p>
          )}
          {(provinces.isError || (province && wards.isError)) && (
            <div className="space-y-2">
              <p role="alert">
                Không thể tải gợi ý địa chỉ. Hãy thử lại hoặc nhập thủ công.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void (provinces.isError ? provinces.refetch() : wards.refetch())}
              >
                Tải lại gợi ý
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
            Dùng địa chỉ gợi ý
          </Button>
        </fieldset>
      )}
    </div>
  );
}
