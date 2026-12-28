import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { carrierService } from '@/features/carriers/services/carrierService';
import { useWarehouseOptions } from '@/features/inventory/hooks/useWarehouseOptions';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { formatDate } from '@/shared/utils/formatDate';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError } from '@/shared/types/api.types';
import { deliveryRuleService, type DeliveryRoute, type DeliveryRule, type DeliveryTerms } from './deliveryRuleService';

const key = ['delivery-estimate-rules'];
const field = 'block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm';
const dateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short' });
const errorText = (error: unknown) => {
  if (error instanceof AppError) {
    return error.code === 'FORBIDDEN'
      ? 'Tài khoản này chưa được phép truy cập cấu hình tuyến giao hàng.'
      : getAdminErrorMessage(error, 'Không thể xử lý quy tắc giao hàng.');
  }
  return 'Không tải hoặc lưu được cấu hình tuyến giao hàng.';
};

function PageButtons({ page, hasNext, update }: { page: number; hasNext?: boolean; update: (page: number) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="secondary" disabled={!page} onClick={() => update(page - 1)}>Trang trước</Button>
      <Button type="button" size="sm" variant="secondary" disabled={!hasNext} onClick={() => update(page + 1)}>Trang sau</Button>
    </div>
  );
}

function RuleEditor({ carrierId, rule, onSaved }: { carrierId: string; rule?: DeliveryRule; onSaved: (rule: DeliveryRule) => void }) {
  const [province, setProvince] = useState(rule?.route.provinceCode ?? '');
  const [active, setActive] = useState(rule?.terms.active ?? false);
  const provinces = useQuery({ queryKey: ['locations', 'provinces'], queryFn: deliveryRuleService.provinces });
  const wards = useQuery({
    queryKey: ['locations', 'wards', province], queryFn: () => deliveryRuleService.wards(province),
    enabled: Boolean(province) && !rule,
  });
  const warehouses = useWarehouseOptions();
  const calendars = useQuery({ queryKey: [...key, 'calendars'], queryFn: deliveryRuleService.calendars });
  const save = useMutation({
    mutationFn: ({ route, terms }: { route: DeliveryRoute; terms: DeliveryTerms }) => rule
      ? deliveryRuleService.edit(rule.id, rule.revision, terms) : deliveryRuleService.create(route, terms),
    onSuccess: onSaved,
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (name: string) => String(data.get(name) ?? '').trim();
    const route = rule?.route ?? {
      carrierId, serviceCode: get('serviceCode'), warehouseId: get('warehouseId'),
      provinceCode: province, wardCode: get('wardCode') || null,
    };
    const terms = {
      calendarId: get('calendarId'),
      minBusinessDays: Number(get('minimum')),
      maxBusinessDays: Number(get('maximum')),
      priority: Number(get('priority')),
      effectiveFrom: get('effectiveFrom'),
      effectiveUntil: get('effectiveUntil') || null,
      active,
      guaranteed: data.has('guaranteed'),
      coverageReference: get('coverage') || null,
    };
    save.mutate({ route, terms });
  };

  const terms = rule?.terms;
  const missingCalendar = terms && !calendars.data?.some((option) => option.id === terms.calendarId);
  const missingNewRouteOptions = !rule && (!provinces.data?.length || !warehouses.data?.length || wards.isError);
  return (
    <form className="space-y-4" onSubmit={submit}>
      <h2 className="font-semibold">{rule ? 'Điều kiện tuyến · Lần sửa ' + rule.revision : 'Thêm tuyến giao hàng'}</h2>
      {rule ? (
        <p className="text-sm text-gray-600">
          Dịch vụ {rule.route.serviceCode} · Tỉnh {rule.route.provinceCode}
          {rule.route.wardCode ? ' · Xã ' + rule.route.wardCode : ' · Toàn tỉnh'}
        </p>
      ) : (
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Mã dịch vụ carrier<input className={field} required maxLength={100} name="serviceCode" /></label>
          <label className="space-y-1 text-sm">Kho xuất
            <select className={field} required name="warehouseId" defaultValue="">
              <option value="" disabled>Chọn kho</option>
              {warehouses.data?.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Tỉnh/Thành phố
            <select className={field} required value={province} onChange={(event) => setProvince(event.target.value)}>
              <option value="" disabled>Chọn tỉnh/thành phố</option>
              {provinces.data?.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Xã/Phường/Đặc khu
            <select className={field} name="wardCode" key={province} disabled={!province || wards.isPending || wards.isError} defaultValue="">
              <option value="">Toàn tỉnh/thành phố</option>
              {wards.data?.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
          {wards.isFetching && province ? <p role="status" className="text-sm">Đang tải xã/phường…</p> : null}
          {provinces.isError || warehouses.isError || wards.isError ? <p role="alert" className="text-sm">Không tải được danh mục địa chỉ hoặc kho.</p> : null}
          {provinces.data?.length === 0 ? <p className="text-sm">Danh mục tỉnh chưa được nạp.</p> : null}
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">Lịch carrier
          <select className={field} name="calendarId" required defaultValue={terms?.calendarId ?? ''}>
            <option value="" disabled>Chọn lịch vận chuyển</option>
            {missingCalendar ? <option value={terms.calendarId}>Lịch hiện tại đang tạm dừng</option> : null}
            {calendars.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">Ngày tối thiểu
          <input className={field} name="minimum" type="number" required min="0" max="90" defaultValue={terms?.minBusinessDays} />
        </label>
        <label className="space-y-1 text-sm">Ngày tối đa
          <input className={field} name="maximum" type="number" required min="0" max="90" defaultValue={terms?.maxBusinessDays} />
        </label>
        <label className="space-y-1 text-sm">Độ ưu tiên (số thấp hơn trước)
          <input className={field} name="priority" type="number" required min="0" max="100000" defaultValue={terms?.priority} />
        </label>
        <label className="space-y-1 text-sm">Bắt đầu áp dụng
          <input className={field} name="effectiveFrom" type="date" required defaultValue={terms?.effectiveFrom} />
        </label>
        <label className="space-y-1 text-sm">Ngày kết thúc (không bao gồm)
          <input className={field} name="effectiveUntil" type="date" defaultValue={terms?.effectiveUntil ?? ''} />
        </label>
      </div>
      <label className="block space-y-1 text-sm">Mã xác nhận vùng phục vụ
        <input className={field} name="coverage" maxLength={200} required={active} defaultValue={terms?.coverageReference ?? ''} />
      </label>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Kích hoạt khi hợp lệ
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="guaranteed" defaultChecked={terms?.guaranteed} /> Có cam kết đã xác nhận
        </label>
      </div>
      {calendars.isError || save.isError ? <p role="alert" className="text-sm text-danger-700">{errorText(calendars.error ?? save.error)}</p> : null}
      {calendars.data?.length === 0 ? <p className="text-sm">Cần lịch carrier hoạt động để tạo tuyến.</p> : null}
      <Button type="submit" isLoading={save.isPending} disabled={save.isPending || !calendars.isSuccess || missingNewRouteOptions || (!rule && !calendars.data.length)}>
        Lưu tuyến
      </Button>
    </form>
  );
}

function RulePreview({ route }: { route: DeliveryRoute }) {
  const preview = useMutation({ mutationFn: (date: string) => deliveryRuleService.preview(route, date) });
  return (
    <form className="space-y-2 border-t border-gray-200 pt-4" onSubmit={(event) => {
      event.preventDefault();
      preview.mutate(String(new FormData(event.currentTarget).get('date')));
    }}>
      <h2 className="font-semibold">Kiểm tra tuyến tại một ngày</h2>
      <div className="flex max-w-md flex-wrap items-end gap-2">
        <label className="min-w-[10rem] flex-1 space-y-1 text-sm">Ngày kiểm tra<input className={field} name="date" type="date" required /></label>
        <Button type="submit" variant="secondary" isLoading={preview.isPending}>Tính thử</Button>
      </div>
      {preview.isSuccess ? <p role="status" className="text-sm">{preview.data.estimate
        ? `${preview.data.estimate.minBusinessDays}–${preview.data.estimate.maxBusinessDays} ngày làm việc từ khi carrier nhận hàng · ${preview.data.estimate.guaranteed ? 'Có cam kết' : 'Dự kiến'}`
        : 'Không có tuyến đang hiệu lực.'}</p> : null}
      {preview.isError ? <p role="alert" className="text-sm text-danger-700">{errorText(preview.error)}</p> : null}
    </form>
  );
}

function RuleHistory({ id }: { id: string }) {
  const [page, setPage] = useState(0);
  const history = useQuery({ queryKey: [...key, 'history', id, page], queryFn: () => deliveryRuleService.history(id, page) });
  return (
    <section className="space-y-2 border-t border-gray-200 pt-4">
      <h2 className="font-semibold">Lịch sử tuyến</h2>
      {history.isError ? <p role="alert">{errorText(history.error)}</p> : null}
      {history.isPending ? <p role="status">Đang tải lịch sử…</p> : null}
      <ul className="space-y-2 text-sm">
        {history.data?.items.map((item) => <li key={item.revision} className="break-words">
          Lần sửa {item.revision} · {dateTime.format(new Date(item.changedAt))} · {item.changedBy}
        </li>)}
      </ul>
      <PageButtons page={page} hasNext={history.data?.hasNext} update={setPage} />
    </section>
  );
}

export function DeliveryRulePage() {
  const [carrier, setCarrier] = useState('');
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<DeliveryRule | 'new'>();
  const selected = editor === 'new' ? undefined : editor;
  const editorRegion = useRef<HTMLElement>(null);
  useEffect(() => {
    if (editor === 'new') editorRegion.current?.focus();
  }, [editor]);
  const [notice, setNotice] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const client = useQueryClient();
  const carriers = useQuery({
    queryKey: [...key, 'carriers'],
    queryFn: () => carrierService.getList({ page: 0, size: 100, sort: 'name,asc' }),
  });
  const list = useQuery({
    queryKey: [...key, 'list', carrier, page],
    queryFn: () => deliveryRuleService.list(carrier, page),
    enabled: Boolean(carrier),
    retry: false,
  });
  const warehouses = useWarehouseOptions(list.isSuccess);
  const calendars = useQuery({
    queryKey: [...key, 'calendars'],
    queryFn: deliveryRuleService.calendars,
    enabled: list.isSuccess,
  });
  const onSaved = (rule: DeliveryRule) => {
    setEditor(rule);
    setNotice('Đã lưu tuyến giao hàng.');
    void client.invalidateQueries({ queryKey: [...key, 'list'] });
    void client.invalidateQueries({ queryKey: [...key, 'history', rule.id] });
  };
  return (
    <AdminLayout>
      <div className="space-y-5">
        <PageHeader
          title="Quy tắc dự kiến thời gian giao hàng"
          actions={
            list.isSuccess ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={() => setPreviewOpen(true)}>
                  Xem thử
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setEditor('new');
                    setNotice('');
                  }}
                >
                  Thêm tuyến
                </Button>
              </div>
            ) : undefined
          }
        />
        <Modal
          open={previewOpen && list.isSuccess}
          title="Xem thử tuyến giao hàng"
          onClose={() => setPreviewOpen(false)}
          footer={<Button type="button" variant="secondary" onClick={() => setPreviewOpen(false)}>Đóng</Button>}
        >
          {selected ? (
            <>
              <p className="break-words text-sm">Tuyến đã chọn: {selected.route.serviceCode}</p>
              <RulePreview key={selected.id + ':' + selected.revision} route={selected.route} />
            </>
          ) : (
            <p className="text-sm">Đóng hộp thoại và chọn một tuyến trong danh sách để xem thử.</p>
          )}
        </Modal>
        <label className="block max-w-sm space-y-1 text-sm">
          Đơn vị vận chuyển
          <select
            className={field}
            value={carrier}
            onChange={(event) => {
              setCarrier(event.target.value);
              setEditor(undefined);
              setPage(0);
              setNotice('');
            }}
          >
            <option value="">Chọn đơn vị vận chuyển</option>
            {carriers.data?.items.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {(carriers.isError || list.isError) && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <p>{errorText(carriers.error ?? list.error)}</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void (carriers.isError ? carriers.refetch() : list.refetch())}
            >
              Tải lại
            </Button>
          </div>
        )}
        {carrier && list.isPending ? <p role="status">Đang tải tuyến…</p> : null}
        {notice ? <p role="status">{notice}</p> : null}
        {list.isSuccess ? (
          <div className="min-w-0 space-y-5">
            <section
              aria-label="Các tuyến"
              className="min-w-0 rounded-xl border border-gray-200 bg-white"
            >
              <h2 className="border-b px-4 py-3 text-sm font-semibold">Danh sách tuyến</h2>
              {list.data.items.length === 0 ? (
                <p className="p-4 text-sm">Đối tác này chưa có tuyến.</p>
              ) : (
                <table className="block w-full text-left text-sm lg:table">
                  <thead className="hidden bg-gray-50 text-xs text-gray-600 lg:table-header-group">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Kho / dịch vụ
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Địa bàn / ngày làm việc
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Lịch xử lý và giao hàng
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Hiệu lực
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Ưu tiên
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Trạng thái
                      </th>
                    </tr>
                  </thead>
                  <tbody className="block divide-y divide-gray-200 lg:table-row-group">
                    {list.data.items.map((rule) => (
                      <tr
                        key={rule.id}
                        className={`grid grid-cols-2 gap-x-3 gap-y-2 px-4 py-3 lg:table-row lg:p-0 ${selected?.id === rule.id ? 'bg-primary-50' : ''}`}
                      >
                        <th
                          scope="row"
                          className="col-span-2 block min-w-0 lg:table-cell lg:max-w-48 lg:px-4 lg:py-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditor(rule);
                              setNotice('');
                            }}
                            aria-pressed={selected?.id === rule.id}
                            className="max-w-full break-words text-left font-semibold text-primary-700 hover:underline"
                          >
                            {rule.route.serviceCode}
                          </button>
                          <span className="block break-all text-xs font-normal text-gray-600">
                            {warehouses.data?.find(
                              (warehouse) => warehouse.id === rule.route.warehouseId,
                            )?.name ?? rule.route.warehouseId}
                          </span>
                        </th>
                        <td className="block lg:table-cell lg:px-4 lg:py-3">
                          <span className="block text-xs text-gray-600 lg:hidden">
                            Địa bàn / ngày làm việc
                          </span>
                          <span className="block">
                            Tỉnh {rule.route.provinceCode}
                            {rule.route.wardCode ? ' · Xã ' + rule.route.wardCode : ''}
                          </span>
                          <span className="block">
                            {rule.terms.minBusinessDays}–{rule.terms.maxBusinessDays} ngày
                          </span>
                        </td>
                        <td className="block min-w-0 [overflow-wrap:anywhere] lg:table-cell lg:max-w-44 lg:px-4 lg:py-3">
                          <span className="block text-xs text-gray-600 lg:hidden">
                            Lịch xử lý và giao hàng
                          </span>
                          <span>
                            {calendars.data?.find((calendar) => calendar.id === rule.terms.calendarId)
                              ?.name ?? rule.terms.calendarId}
                          </span>
                        </td>
                        <td className="block lg:table-cell lg:px-4 lg:py-3">
                          <span className="block text-xs text-gray-600 lg:hidden">Hiệu lực</span>
                          <span className="block">{formatDate(rule.terms.effectiveFrom)}</span>
                          <span className="block">
                            {rule.terms.effectiveUntil
                              ? formatDate(rule.terms.effectiveUntil)
                              : 'Không thời hạn'}
                          </span>
                        </td>
                        <td className="block lg:table-cell lg:px-4 lg:py-3">
                          <span className="block text-xs text-gray-600 lg:hidden">Ưu tiên</span>
                          <span>{rule.terms.priority}</span>
                        </td>
                        <td className="block lg:table-cell lg:px-4 lg:py-3">
                          <span className="block text-xs text-gray-600 lg:hidden">Trạng thái</span>
                          {rule.terms.active ? 'Áp dụng theo ngày' : 'Tạm dừng'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="border-t px-4 py-3">
                <PageButtons page={page} hasNext={list.data.hasNext} update={setPage} />
              </div>
            </section>
            {editor && (
              <section
                ref={editorRegion}
                tabIndex={-1}
                aria-label="Cấu hình tuyến"
                className="min-w-0 space-y-5 rounded-xl border border-gray-200 bg-white p-4"
              >
                <RuleEditor
                  key={selected ? selected.id + ':' + selected.revision : carrier}
                  carrierId={carrier}
                  rule={selected}
                  onSaved={onSaved}
                />
                {selected ? (
                  <>
                    <RulePreview
                      key={selected.id + ':' + selected.revision}
                      route={selected.route}
                    />
                    <RuleHistory key={selected.id} id={selected.id} />
                  </>
                ) : null}
              </section>
            )}
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
}
