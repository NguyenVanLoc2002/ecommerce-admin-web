import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { formatDate, formatDateTimeSeconds } from '@/shared/utils/formatDate';
import { Modal } from '@/shared/components/ui/Modal';
import { formatPercent, parsePercent, validPeriods } from './rateInput';
import { useEffect, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { productService } from '@/features/products/services/productService';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import type { StaffPermissions } from '@/features/users/types/staffPermission.types';
import { useAuthStore } from '@/shared/stores/authStore';
import type { AuthUser } from '@/shared/types/auth.types';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { AppError } from '@/shared/types/api.types';
import {
  taxService,
  type TaxCategory,
  type TaxRate,
  type TaxSchedule,
  type TaxTreatment,
} from './taxService';

const queryKey = ['tax-configuration'];
const inputClass = 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm';
const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const fmt = new Intl.NumberFormat('vi-VN');
class TaxWriteUnavailable extends Error {}

function msg(error: unknown, action: 'read' | 'write' = 'read') {
  if (error instanceof TaxWriteUnavailable) {
    return 'Không thể xác nhận quyền chỉnh sửa cấu hình thuế. Thay đổi chưa được gửi.';
  }
  if ((error instanceof AppError && error.code === 'FORBIDDEN') ||
      (isAxiosError(error) && error.response?.status === 403)) {
    return action === 'write'
      ? 'Bạn không có quyền thực hiện thay đổi cấu hình thuế này.'
      : 'Bạn không có quyền xem dữ liệu thuế này.';
  }
  if (error instanceof AppError) return getAdminErrorMessage(error, 'Không thể xử lý yêu cầu về thuế. Vui lòng thử lại.');
  return action === 'write'
    ? 'Không thể lưu cấu hình thuế. Kiểm tra kết nối hoặc thử lại.'
    : 'Không thể tải dữ liệu thuế. Kiểm tra kết nối hoặc thử tải lại.';
}

type RequireTaxWrite = () => Promise<void>;

function actorKey(user: AuthUser | null) {
  return user?.id != null ? `id:${user.id}` : user?.email ? `email:${user.email}` : null;
}

function permitsTaxWrite(data: StaffPermissions | undefined) {
  return data?.active === true &&
    data.permissions?.some(({ code, allowed }) => code === 'order.tax.write' && allowed === true) === true;
}

function useTaxWriteAccess() {
  const actor = useAuthStore(({ user }) => actorKey(user));
  const permissions = useStaffSessionPermissions({ refetchOnWindowFocus: true });

  return {
    canWrite: Boolean(actor && permissions.isSuccess && permitsTaxWrite(permissions.data)),
    requireWrite: async () => {
      if (!actor || actorKey(useAuthStore.getState().user) !== actor) throw new TaxWriteUnavailable();
      const fresh = await permissions.refetch();
      if (actorKey(useAuthStore.getState().user) !== actor ||
          !fresh.isSuccess || !permitsTaxWrite(fresh.data)) throw new TaxWriteUnavailable();
    },
  };
}

function CategoryForm({
  category,
  onSaved,
  requireWrite,
}: {
  category?: TaxCategory;
  onSaved: (code: string) => void;
  requireWrite: RequireTaxWrite;
}) {
  const [code, setCode] = useState(category?.code ?? '');
  const [name, setName] = useState(category?.name ?? '');
  const [treatment, setTreatment] = useState<TaxTreatment>(category?.treatment ?? 'TAXABLE');
  const [active, setActive] = useState(category?.active ?? true);
  const save = useMutation({
    mutationFn: async () => {
      await requireWrite();
      return category
        ? taxService.update(category.code, { name: name.trim(), active })
        : taxService.create({ code, name: name.trim(), treatment });
    },
    onSuccess: (result) => onSaved(result.code),
  });

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}
    >
      <h2 className="font-semibold">{category ? 'Thông tin nhóm thuế' : 'Tạo nhóm thuế'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          Mã nhóm
          <input
            required
            className={inputClass}
            value={code}
            disabled={Boolean(category)}
            pattern="[A-Z][A-Z0-9_]{1,39}"
            onChange={(event) => setCode(event.target.value.toUpperCase())}
          />
        </label>
        <label className="space-y-1 text-sm">
          Tên hiển thị
          <input
            required
            className={inputClass}
            maxLength={150}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm">
          Cách xử lý thuế
          <select
            className={inputClass}
            value={treatment}
            disabled={Boolean(category)}
            onChange={(event) => setTreatment(event.target.value as TaxTreatment)}
          >
            <option value="TAXABLE">Chịu thuế</option>
            <option value="NON_TAXABLE">Không chịu thuế</option>
          </select>
        </label>
        {category ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
            />{' '}
            Hoạt động
          </label>
        ) : null}
      </div>
      {save.isError ? (
        <p role="alert" className="text-sm text-danger-700">
          {msg(save.error, 'write')}
        </p>
      ) : null}
      <Button type="submit" isLoading={save.isPending}>
        Lưu nhóm thuế
      </Button>
    </form>
  );
}

function ScheduleForm({
  schedule,
  onSaved,
  requireWrite,
}: {
  schedule: TaxSchedule;
  onSaved: (code: string) => void;
  requireWrite: RequireTaxWrite;
}) {
  const [rows, setRows] = useState(() =>
    schedule.rates.map((rate, index) => ({
      id: index.toString(),
      percent: formatPercent(rate.fraction),
      ...rate,
    })),
  );
  const { code, revision } = schedule.category;
  const [review, setReview] = useState(false);
  const correct = validPeriods(rows) && rows.every((r) => parsePercent(r.percent) !== null);
  const summary = (rates: TaxRate[]) =>
    rates.map((rate) => (
      <li key={rate.effectiveFrom}>
        {rate.effectiveFrom.split('-').reverse().join('/')} →{' '}
        {rate.effectiveUntil?.split('-').reverse().join('/') ?? 'Không thời hạn'} ·{' '}
        {formatPercent(rate.fraction)}% · {rate.active ? 'Áp dụng' : 'Tạm dừng'}
      </li>
    ));

  const save = useMutation({
    mutationFn: async () => {
      await requireWrite();
      return taxService.configure(
        code,
        revision,
        rows.map(({ fraction, effectiveFrom, effectiveUntil, active }) => ({
          fraction,
          effectiveFrom,
          effectiveUntil,
          active,
        })),
      );
    },
    onSuccess: () => onSaved(code),
  });
  const change = (id: string, next: Partial<TaxRate> & { percent?: string }) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...next } : row)));

  return (
    <form
      className="space-y-4 border-t border-gray-200 pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (correct && !save.isPending) setReview(true);
      }}
    >
      <h2 className="font-semibold">Lịch thuế suất · Lần sửa {revision}</h2>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table aria-label="Lịch thuế suất" className="block w-full text-left text-sm lg:table">
          <thead className="hidden bg-gray-50 text-xs text-gray-600 lg:table-header-group">
            <tr>
              <th scope="col" className="px-2 py-3">
                Thuế suất (%)
              </th>
              <th scope="col" className="px-2 py-3">
                Ngày bắt đầu
              </th>
              <th scope="col" className="px-2 py-3">
                Ngày kết thúc
              </th>
              <th scope="col" className="px-2 py-3">
                Áp dụng
              </th>
              <th scope="col" className="px-2 py-3">
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-gray-200 lg:table-row-group">
            {rows.map((rate) => (
              <tr key={rate.id} className="grid gap-2 p-3 lg:table-row lg:p-0">
                <td className="block min-w-0 lg:table-cell lg:w-24 lg:px-2 lg:py-2">
                  <label className="space-y-1 text-sm">
                    <span className="lg:sr-only">Thuế suất (%)</span>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      required
                      value={rate.percent}
                      onChange={(event) =>
                        change(rate.id, {
                          percent: event.target.value,
                          fraction: parsePercent(event.target.value) ?? 0,
                        })
                      }
                    />
                  </label>
                </td>
                <td className="block min-w-0 lg:table-cell lg:px-2 lg:py-2">
                  <label className="space-y-1 text-sm">
                    <span className="lg:sr-only">Ngày bắt đầu</span>
                    <input
                      className={inputClass}
                      type="date"
                      required
                      value={rate.effectiveFrom}
                      onChange={(event) => change(rate.id, { effectiveFrom: event.target.value })}
                    />
                  </label>
                </td>
                <td className="block min-w-0 lg:table-cell lg:px-2 lg:py-2">
                  <label className="space-y-1 text-sm">
                    <span className="lg:sr-only">Ngày kết thúc (không bao gồm)</span>
                    <input
                      className={inputClass}
                      type="date"
                      value={rate.effectiveUntil ?? ''}
                      onChange={(event) =>
                        change(rate.id, { effectiveUntil: event.target.value || null })
                      }
                    />
                  </label>
                </td>
                <td className="block lg:table-cell lg:px-2 lg:py-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={rate.active}
                      onChange={(event) => change(rate.id, { active: event.target.checked })}
                    />{' '}
                    Áp dụng
                  </label>
                </td>
                <td className="block lg:table-cell lg:px-2 lg:py-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setRows((current) => current.filter((entry) => entry.id !== rate.id))
                    }
                  >
                    Bỏ dòng
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {save.isError ? (
        <p role="alert" className="text-sm text-danger-700">
          {msg(save.error, 'write')}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={rows.length >= 100}
          onClick={() =>
            setRows((current) => [
              ...current,
              {
                id: crypto.randomUUID(),
                percent: '0',
                fraction: 0,
                effectiveFrom: '',
                effectiveUntil: null,
                active: true,
              },
            ])
          }
        >
          Thêm kỳ
        </Button>
        <Button type="submit" isLoading={save.isPending} disabled={!correct || save.isPending}>
          Xem lại lịch thuế
        </Button>
        {!correct && (
          <p role="alert">
            Nhập từ 0 đến 100% với tối đa sáu chữ số thập phân. Các kỳ phải có ngày hợp lệ và không
            chồng lấn.
          </p>
        )}
        <Modal
          open={review}
          title="Đối chiếu lịch thuế"
          onClose={() => setReview(false)}
          footer={
            <>
              <Button type="button" variant="secondary" onClick={() => setReview(false)}>
                Hủy
              </Button>
              <Button
                type="button"
                disabled={!correct || save.isPending}
                onClick={() => {
                  setReview(false);
                  save.mutate();
                }}
              >
                Lưu lịch thuế
              </Button>
            </>
          }
        >
          <h3>
            Trước · {code} · Phiên bản {revision}
          </h3>
          <ul>{summary(schedule.rates)}</ul>
          <h3 className="mt-4">Sau khi lưu</h3>
          <ul>{summary(rows)}</ul>
        </Modal>
      </div>
    </form>
  );
}

function ProductAssignment({
  categories,
  canWrite,
  requireWrite,
}: {
  categories: TaxCategory[];
  canWrite: boolean;
  requireWrite: RequireTaxWrite;
}) {
  const [search, setSearch] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loadedId, setLoadedId] = useState('');
  const products = useQuery({
    queryKey: [...queryKey, 'products', keyword],
    queryFn: () => productService.getList({ keyword, page: 0, size: 10, isDeleted: false }),
    enabled: Boolean(keyword),
  });
  const mutation = useMutation({
    mutationFn: async ({ id, code }: { id: string; code: string | null }) => {
      await requireWrite();
      return taxService.assign(id, code);
    },
  });
  const client = useQueryClient();
  const assignment = useQuery({
    queryKey: [...queryKey, 'assignment', loadedId],
    queryFn: () => taxService.assignment(loadedId),
    enabled: Boolean(loadedId),
    retry: false,
  });

  const selectProduct = (event: FormEvent) => {
    event.preventDefault();
    mutation.reset();
    setLoadedId('');
    setKeyword(search.trim());
  };

  return (
    <section className="space-y-3 border-t border-gray-200 pt-5">
      <h2 className="font-semibold">Gán nhóm thuế cho sản phẩm</h2>
      <form className="flex max-w-lg items-end gap-2" onSubmit={selectProduct}>
        <label className="flex-1 space-y-1 text-sm">
          Tìm sản phẩm
          <input
            className={inputClass}
            value={search}
            required
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <Button type="submit" variant="secondary">
          Tìm kiếm
        </Button>
      </form>
      {products.fetchStatus === 'fetching' ? <p role="status">Đang tìm sản phẩm…</p> : null}
      {products.isError ? <p role="alert">{msg(products.error)}</p> : null}
      {products.data?.items.length === 0 ? (
        <p className="text-sm">Không tìm thấy sản phẩm.</p>
      ) : null}
      {products.data?.items.length ? (
        <ul className="max-w-lg divide-y divide-gray-200 rounded-md border border-gray-200">
          {products.data.items.map((product) => (
            <li key={product.id}>
              <button
                className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 aria-pressed:bg-primary-50"
                type="button"
                aria-pressed={loadedId === product.id}
                onClick={() => {
                  mutation.reset();
                  setLoadedId(product.id);
                }}
              >
                {product.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {products.data?.hasNext ? (
        <p className="text-sm text-gray-600">Nhập tên cụ thể hơn để thu hẹp kết quả.</p>
      ) : null}
      {assignment.isFetching ? <p role="status">Đang tải nhóm thuế…</p> : null}
      {assignment.isError ? <p role="alert">{msg(assignment.error)}</p> : null}
      {assignment.data && canWrite ? (
        <form
          key={loadedId + ':' + assignment.data.categoryCode}
          className="flex max-w-lg items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (mutation.isPending) return;
            const code = String(new FormData(event.currentTarget).get('category') ?? '') || null;
            mutation.mutate(
              { id: loadedId, code },
              {
                onSuccess: (result) =>
                  client.setQueryData([...queryKey, 'assignment', loadedId], result),
              },
            );
          }}
        >
          <label className="flex-1 space-y-1 text-sm">
            Nhóm thuế của sản phẩm
            <select
              className={inputClass}
              name="category"
              defaultValue={assignment.data.categoryCode ?? ''}
            >
              <option value="">Mặc định của shop</option>
              {categories
                .filter(
                  (category) => category.active || category.code === assignment.data?.categoryCode,
                )
                .map((category) => (
                  <option key={category.code} value={category.code} disabled={!category.active}>
                    {category.name}
                  </option>
                ))}
            </select>
          </label>
          <Button type="submit" isLoading={mutation.isPending}>
            Lưu
          </Button>
        </form>
      ) : assignment.data ? (
        <dl className="text-sm">
          <dt className="text-gray-600">Nhóm thuế của sản phẩm</dt>
          <dd className="font-medium">
            {assignment.data.categoryCode
              ? categories.find(({ code }) => code === assignment.data?.categoryCode)?.name ??
                assignment.data.categoryCode
              : 'Mặc định của shop'}
          </dd>
        </dl>
      ) : null}
      {mutation.isSuccess ? <p role="status">Đã lưu nhóm thuế của sản phẩm.</p> : null}
      {mutation.isError ? <p role="alert">{msg(mutation.error, 'write')}</p> : null}
    </section>
  );
}

function AuditHistory({ code }: { code: string }) {
  const [before, setBefore] = useState(0);
  const audit = useQuery({
    queryKey: [...queryKey, 'audit', code, before],
    queryFn: () => taxService.audit(code, before),
  });
  return (
    <section className="space-y-2 border-t border-gray-200 pt-5">
      <h2 className="font-semibold">Lịch sử thay đổi</h2>
      {audit.isPending ? <p role="status">Đang tải lịch sử…</p> : null}
      {audit.isError ? <p role="alert">{msg(audit.error)}</p> : null}
      {audit.data?.length === 0 ? (
        <p className="text-sm text-gray-600">Chưa có lần thay đổi.</p>
      ) : null}
      <ul className="divide-y divide-gray-200">
        {audit.data?.map((entry) => (
          <li key={entry.id} className="py-2 text-sm">
            <details>
              <summary className="cursor-pointer">
                {entry.event} · {formatDateTimeSeconds(entry.changedAt)}
              </summary>
              <p className="my-2 break-words">Tài khoản {entry.actor}</p>
              <pre className="overflow-auto whitespace-pre-wrap break-words">{entry.details}</pre>
            </details>
          </li>
        ))}
      </ul>
      {before > 0 ? (
        <Button type="button" variant="secondary" onClick={() => setBefore(0)}>
          Mới nhất
        </Button>
      ) : null}
      {audit.data?.length === 20 ? (
        <Button type="button" variant="secondary" onClick={() => setBefore(audit.data![19].id)}>
          Cũ hơn
        </Button>
      ) : null}
    </section>
  );
}

function OrderEstimate() {
  const [id, setId] = useState('');
  const estimate = useMutation({ mutationFn: taxService.estimate });
  return (
    <section className="space-y-3 border-t border-gray-200 pt-5">
      <h2 className="font-semibold">Ước tính VAT của đơn hàng</h2>
      <form
        className="flex max-w-lg items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          estimate.mutate(id.trim());
        }}
      >
        <label className="flex-1 space-y-1 text-sm">
          Mã đơn hàng
          <input
            className={inputClass}
            pattern={uuidPattern}
            required
            value={id}
            onChange={(event) => setId(event.target.value)}
          />
        </label>
        <Button type="submit" variant="secondary" isLoading={estimate.isPending}>
          Xem ước tính
        </Button>
      </form>
      {estimate.isError ? <p role="alert">{msg(estimate.error)}</p> : null}
      {estimate.data ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt>Tổng đã gồm thuế</dt>
            <dd>{fmt.format(estimate.data.gross)} ₫</dd>
          </div>
          <div>
            <dt>Tổng trước thuế</dt>
            <dd>{fmt.format(estimate.data.net)} ₫</dd>
          </div>
          <div>
            <dt>VAT ước tính</dt>
            <dd>{fmt.format(estimate.data.vat)} ₫</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}

export function TaxConfigurationPage() {
  const client = useQueryClient();
  const [selected, setSelected] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState('');
  const { canWrite, requireWrite } = useTaxWriteAccess();

  useEffect(() => {
    if (!canWrite) setCreating(false);
  }, [canWrite]);

  const categories = useQuery({
    queryKey: [...queryKey, 'categories'],
    queryFn: taxService.list,
    retry: false,
  });
  const schedule = useQuery({
    queryKey: [...queryKey, 'schedule', selected],
    queryFn: () => taxService.get(selected!),
    enabled: Boolean(selected),
  });
  const onSaved = (code: string) => {
    void client.invalidateQueries({ queryKey });
    setSelected(code);
    setCreating(false);
    setStatus('Đã lưu thay đổi.');
  };
  return (
    <AdminLayout>
      <div className="space-y-5">
        <PageHeader
          title="Cấu hình VAT"
          actions={
            categories.isSuccess && canWrite ? (
              <Button
                type="button"
                onClick={() => {
                  setSelected(undefined);
                  setCreating(true);
                  setStatus('');
                }}
              >
                Tạo nhóm
              </Button>
            ) : undefined
          }
        />
        {categories.isPending ? <p role="status">Đang tải nhóm thuế…</p> : null}
        {categories.isError ? <p role="alert">{msg(categories.error)}</p> : null}
        {status ? <p role="status">{status}</p> : null}
        {categories.isSuccess ? (
          <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]">
            <section
              aria-label="Danh sách nhóm thuế"
              className="min-w-0 rounded-xl border border-gray-200 bg-white"
            >
              <h2 className="border-b px-4 py-3 text-sm font-semibold">Danh sách nhóm thuế</h2>
              {categories.data.length === 0 ? (
                <p className="p-4 text-sm">Chưa có nhóm thuế.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[21rem] text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-600">
                      <tr>
                        <th scope="col" className="px-4 py-3">
                          Nhóm thuế
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Cách xử lý
                        </th>
                        <th scope="col" className="px-4 py-3">Phiên bản</th>
                        <th scope="col" className="px-4 py-3">
                          Trạng thái
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {categories.data.map((category) => (
                        <tr
                          key={category.code}
                          className={selected === category.code ? 'bg-primary-50' : undefined}
                        >
                          <th scope="row" className="max-w-56 px-4 py-3">
                            <button
                              type="button"
                              aria-pressed={selected === category.code}
                              className="max-w-full break-words text-left font-semibold text-primary-700 hover:underline"
                              onClick={() => {
                                setSelected(category.code);
                                setCreating(false);
                                setStatus('');
                              }}
                            >
                              {category.name}
                            </button>
                            <span className="block break-all text-xs font-normal text-gray-600">
                              {category.code}
                            </span>
                          </th>
                          <td className="px-4 py-3">
                            {category.treatment === 'TAXABLE' ? 'Chịu thuế' : 'Không chịu thuế'}
                          </td>
                          <td className="px-4 py-3">{category.revision}</td>
                          <td className="px-4 py-3">
                            {category.active ? 'Đang hoạt động' : 'Tạm dừng'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            {(creating && canWrite) || selected ? (
              <section aria-label="Chi tiết nhóm thuế" className="min-w-0 space-y-4 rounded-xl border border-gray-200 bg-white p-4">
                {creating && canWrite ? (
                  <CategoryForm key="new" onSaved={onSaved} requireWrite={requireWrite} />
                ) : null}
                {selected && schedule.isPending ? <p role="status">Đang tải lịch thuế…</p> : null}
                {schedule.isError ? <p role="alert">{msg(schedule.error)}</p> : null}
                {schedule.data ? (
                  <div key={schedule.data.category.code + ':' + schedule.data.category.revision} className="space-y-4">
                    <h2 className="break-words font-semibold">{schedule.data.category.name}</h2>
                    <dl className="space-y-2 text-sm">
                      <div><dt className="text-gray-600">Mã nhóm</dt><dd className="break-all">{schedule.data.category.code}</dd></div>
                      <div><dt className="text-gray-600">Cách xử lý thuế</dt><dd>{schedule.data.category.treatment === 'TAXABLE' ? 'Chịu thuế' : 'Không chịu thuế'}</dd></div>
                      <div><dt className="text-gray-600">Phiên bản</dt><dd>{schedule.data.category.revision}</dd></div>
                    </dl>
                    {canWrite ? (
                      <details className="rounded-lg border p-3">
                        <summary className="cursor-pointer text-sm font-medium">Sửa nhóm</summary>
                        <div className="pt-3">
                          <CategoryForm category={schedule.data.category} onSaved={onSaved} requireWrite={requireWrite} />
                        </div>
                      </details>
                    ) : null}
                    <details className="rounded-lg border p-3">
                      <summary className="cursor-pointer text-sm font-medium">Lịch sử nhóm</summary>
                      <div className="pt-3"><AuditHistory code={schedule.data.category.code} /></div>
                    </details>
                  </div>
                ) : null}
              </section>
            ) : null}
            {schedule.data ? (
              <section aria-label="Lịch thuế suất" className="min-w-0 space-y-4 rounded-xl border border-gray-200 bg-white p-4 xl:col-span-2">
                <h2 className="font-semibold">Lịch thuế suất</h2>
                {schedule.data.rates.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table aria-label="Lịch thuế suất đã lưu" className="w-full min-w-[22rem] text-left text-sm">
                      <thead className="border-b bg-gray-50">
                        <tr>
                          <th scope="col" className="p-2">Thuế suất</th>
                          <th scope="col" className="p-2">Ngày bắt đầu</th>
                          <th scope="col" className="p-2">Ngày kết thúc</th>
                          <th scope="col" className="p-2">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {schedule.data.rates.map((rate, index) => (
                          <tr key={index}>
                            <td className="p-2">{formatPercent(rate.fraction)}%</td>
                            <td className="p-2">{formatDate(rate.effectiveFrom)}</td>
                            <td className="p-2">{formatDate(rate.effectiveUntil)}</td>
                            <td className="p-2">{rate.active ? 'Đang hoạt động' : 'Tạm dừng'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="text-sm">Chưa có lịch thuế suất.</p>}
                {canWrite ? (
                  <details key={schedule.data.category.code + ':' + schedule.data.category.revision} className="rounded-lg border p-3">
                    <summary className="cursor-pointer text-sm font-medium">Chỉnh lịch thuế</summary>
                    <div className="pt-3">
                      <ScheduleForm schedule={schedule.data} onSaved={onSaved} requireWrite={requireWrite} />
                    </div>
                  </details>
                ) : null}
              </section>
            ) : null}
            <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2 xl:col-span-2">
              <div className="min-w-0 rounded-xl border bg-white p-4"><ProductAssignment categories={categories.data} canWrite={canWrite} requireWrite={requireWrite} /></div>
              <div className="min-w-0 rounded-xl border bg-white p-4"><OrderEstimate /></div>
            </div>
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
}
