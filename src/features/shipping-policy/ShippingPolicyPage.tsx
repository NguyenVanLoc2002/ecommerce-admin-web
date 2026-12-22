import { Modal } from '@/shared/components/ui/Modal';
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { formatDateTime } from '@/shared/utils/formatDate';
import { AppError } from '@/shared/types/api.types';
import { shippingPolicyService, type Policy, type PolicyStatus } from './shippingPolicyService';

const key = ['shipping-policy'];
const labels: Record<PolicyStatus, string> = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đã công bố',
  ARCHIVED: 'Đã lưu trữ',
};
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const localInput = (value: string) =>
  new Date(value)
    .toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
    .slice(0, 16)
    .replace(' ', 'T');
const fieldClass = 'block w-full rounded-md border border-gray-300 px-3 py-2 text-sm';

const errorMessage = (error: unknown) =>
  error instanceof AppError ? error.message : 'Không thể xử lý yêu cầu. Vui lòng thử lại.';

function Pager({
  page,
  hasNext,
  onChange,
}: {
  page: number;
  hasNext?: boolean;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex gap-2">
      <Button
        variant="secondary"
        size="sm"
        type="button"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        Trang trước
      </Button>
      <Button
        variant="secondary"
        size="sm"
        type="button"
        disabled={!hasNext}
        onClick={() => onChange(page + 1)}
      >
        Trang sau
      </Button>
    </div>
  );
}

function History({ version }: { version: number }) {
  const [page, setPage] = useState(0);
  const history = useQuery({
    queryKey: [...key, 'history', version, page],
    queryFn: () => shippingPolicyService.history(version, page),
  });

  return (
    <section className="space-y-3 border-t border-gray-200 pt-5">
      <h2 className="font-semibold">Lịch sử thay đổi</h2>
      {history.isPending ? <p role="status">Đang tải lịch sử…</p> : null}
      {history.isError ? <p role="alert">{errorMessage(history.error)}</p> : null}
      <ul className="divide-y divide-gray-200">
        {history.data?.items.map((change) => (
          <li key={change.revision} className="py-2">
            <details>
              <summary className="cursor-pointer text-sm">
                Lần sửa {change.revision} · {labels[change.status]} ·{' '}
                {dateFormat.format(new Date(change.changedAt))}
              </summary>
              <p className="my-2 break-words text-sm text-gray-600">
                Người thực hiện {change.actor}
              </p>
              <p className="mb-2 text-sm font-medium">{change.title}</p>
              <p className="whitespace-pre-wrap break-words text-sm">{change.content}</p>
            </details>
          </li>
        ))}
      </ul>
      <Pager page={page} hasNext={history.data?.hasNext} onChange={setPage} />
    </section>
  );
}

function PolicyForm({ policy, onSaved }: { policy?: Policy; onSaved: (policy: Policy) => void }) {
  // Keep the edit bound to the revision the operator actually read.
  const [initialDate] = useState(() => localInput(new Date().toISOString()));
  const saved = {
    title: policy?.title ?? '',
    content: policy?.content ?? '',
    starts: policy ? localInput(policy.effectiveFrom) : initialDate,
    revision: policy?.revision,
  };
  const [edit, setEdit] = useState<typeof saved>();
  const stale = edit !== undefined && edit.revision !== policy?.revision;
  const current = edit ?? saved;
  const { title, content, starts } = current;
  function update(field: 'title' | 'content' | 'starts', value: string) {
    const next = { ...current, [field]: value };
    setEdit(
      !stale &&
        next.title === saved.title &&
        next.content === saved.content &&
        next.starts === saved.starts
        ? undefined
        : next,
    );
  }
  const save = useMutation({
    mutationFn: () => {
      const draft = {
        title: title.trim(),
        content: content.trim(),
        effectiveFrom: new Date(starts + ':00+07:00').toISOString(),
      };
      return policy
        ? shippingPolicyService.edit(policy.version, policy.revision, draft)
        : shippingPolicyService.create(draft);
    },
    onSuccess: (result) => {
      setEdit(undefined);
      onSaved(result);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!stale && !save.isPending) save.mutate();
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <label className="block space-y-1 text-sm font-medium">
        <span>Tiêu đề</span>
        <input
          className={fieldClass}
          maxLength={200}
          required
          value={title}
          readOnly={stale || save.isPending}
          onChange={(event) => update('title', event.target.value)}
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        <span>Bắt đầu hiệu lực (giờ Việt Nam)</span>
        <input
          className={fieldClass}
          type="datetime-local"
          required
          value={starts}
          readOnly={stale || save.isPending}
          onChange={(event) => update('starts', event.target.value)}
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        <span>Nội dung</span>
        <textarea
          className={fieldClass}
          maxLength={20000}
          required
          rows={12}
          value={content}
          readOnly={stale || save.isPending}
          onChange={(event) => update('content', event.target.value)}
        />
      </label>
      {stale && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm"
        >
          <p>
            Bản nháp đã thay đổi từ lần sửa {edit.revision} sang lần sửa {policy?.revision}. Nội
            dung đang nhập được giữ lại để bạn sao chép. Tải bản mới sẽ thay thế nội dung này.
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setEdit(undefined);
              save.reset();
            }}
          >
            Tải bản mới
          </Button>
        </div>
      )}
      {save.isError && !stale ? (
        <p role="alert" className="text-sm text-danger-700">
          {errorMessage(save.error)}
        </p>
      ) : null}
      <Button
        type="submit"
        isLoading={save.isPending}
        disabled={stale || save.isPending || !title.trim() || !content.trim()}
      >
        Lưu bản nháp
      </Button>
    </form>
  );
}

export function ShippingPolicyPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<number | 'new'>();
  const [statusMessage, setStatusMessage] = useState('');
  const capabilities = useQuery({
    queryKey: [...key, 'capabilities'],
    queryFn: shippingPolicyService.capabilities,
    retry: false,
  });
  const permitted =
    capabilities.isSuccess && (capabilities.data.canEdit || capabilities.data.canPublish);
  const [review, setReview] = useState<Policy>();

  const list = useQuery({
    queryKey: [...key, 'list', page],
    queryFn: () => shippingPolicyService.list(page),
    enabled: Boolean(permitted),
  });
  const version = typeof selection === 'number' ? selection : undefined;
  const detail = useQuery({
    queryKey: [...key, 'detail', version],
    queryFn: () => shippingPolicyService.get(version!),
    enabled: version !== undefined && Boolean(permitted),
  });
  const policy = detail.data;
  const refresh = (saved: Policy, message: string) => {
    client.setQueryData([...key, 'detail', saved.version], saved);
    void client.invalidateQueries({ queryKey: [...key, 'list'] });
    void client.invalidateQueries({ queryKey: [...key, 'history', saved.version] });
    setSelection(saved.version);
    setStatusMessage(message);
  };
  const changeStatus = useMutation({
    mutationFn: ({ current, action }: { current: Policy; action: 'publish' | 'archive' }) =>
      shippingPolicyService.changeStatus(current.version, current.revision, action),
    onSuccess: (saved) =>
      refresh(
        saved,
        saved.status === 'PUBLISHED' ? 'Đã công bố phiên bản.' : 'Đã lưu trữ phiên bản.',
      ),
  });
  const select = (next: number | 'new') => {
    setReview(undefined);
    changeStatus.reset();
    setStatusMessage('');
    setSelection(next);
  };

  return (
    <AdminLayout>
      <div className="space-y-5">
        <PageHeader
          title="Chính sách giao hàng"
          actions={
            permitted && capabilities.data?.canEdit ? (
              <Button type="button" onClick={() => select('new')}>
                Tạo bản nháp
              </Button>
            ) : undefined
          }
        />
        {capabilities.isPending ? <p role="status">Đang kiểm tra quyền…</p> : null}
        {capabilities.isError ? <p role="alert">{errorMessage(capabilities.error)}</p> : null}
        {capabilities.isSuccess && !permitted ? (
          <p>Bạn chưa có quyền quản lý chính sách giao hàng.</p>
        ) : null}
        {statusMessage ? <p role="status">{statusMessage}</p> : null}
        {permitted ? (
          <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]">
            <section
              aria-label="Các phiên bản"
              className="min-w-0 rounded-xl border border-gray-200 bg-white"
            >
              <h2 className="border-b px-4 py-3 text-sm font-semibold">Các phiên bản chính sách</h2>
              {list.isPending ? (
                <p role="status" className="p-4">
                  Đang tải phiên bản…
                </p>
              ) : null}
              {list.isError ? (
                <p role="alert" className="p-4">
                  {errorMessage(list.error)}
                </p>
              ) : null}
              {list.data?.items.length === 0 ? (
                <p className="p-4">Chưa có phiên bản chính sách.</p>
              ) : null}
              {list.data && list.data.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[36rem] text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-600">
                      <tr>
                        <th scope="col" className="px-4 py-3">
                          Chính sách
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Phiên bản / lần sửa
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Trạng thái
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Hiệu lực từ
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Công bố lúc
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {list.data.items.map((entry) => (
                        <tr
                          key={entry.version}
                          className={selection === entry.version ? 'bg-primary-50' : undefined}
                        >
                          <th scope="row" className="max-w-64 px-4 py-3">
                            <button
                              type="button"
                              aria-pressed={selection === entry.version}
                              className="max-w-full break-words text-left font-semibold text-primary-700 hover:underline"
                              onClick={() => select(entry.version)}
                            >
                              {entry.title}
                            </button>
                          </th>
                          <td className="px-4 py-3">
                            {entry.version} / {entry.revision}
                          </td>
                          <td className="px-4 py-3">{labels[entry.status]}</td>
                          <td className="px-4 py-3">{formatDateTime(entry.effectiveFrom)}</td>
                          <td className="px-4 py-3">{formatDateTime(entry.publishedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <div className="border-t px-4 py-3">
                <Pager page={page} hasNext={list.data?.hasNext} onChange={setPage} />
              </div>
            </section>
            <section aria-label="Chi tiết chính sách" hidden={selection === undefined} className="min-w-0 space-y-4 rounded-xl border border-gray-200 bg-white p-4">
              {selection === 'new' && capabilities.data?.canEdit ? (
                <PolicyForm key="new" onSaved={(saved) => refresh(saved, 'Đã lưu bản nháp.')} />
              ) : null}
              {version !== undefined && detail.isPending ? (
                <p role="status">Đang tải nội dung…</p>
              ) : null}
              {detail.isError ? <p role="alert">{errorMessage(detail.error)}</p> : null}
              {policy ? (
                <>
                  <h2 className="font-semibold">
                    Phiên bản {policy.version} · {labels[policy.status]}
                  </h2>
                  {policy.status === 'DRAFT' && capabilities.data?.canEdit ? (
                    <PolicyForm
                      key={'form-' + policy.version}
                      policy={policy}
                      onSaved={(saved) => refresh(saved, 'Đã lưu bản nháp.')}
                    />
                  ) : (
                    <>
                      <p className="text-sm text-gray-600">
                        Hiệu lực từ {dateFormat.format(new Date(policy.effectiveFrom))}
                      </p>
                      {policy.status === 'PUBLISHED' ? (
                        <dl className="space-y-1 text-sm text-gray-600">
                          <div><dt className="inline">Công bố lúc </dt><dd className="inline">{formatDateTime(policy.publishedAt)}</dd></div>
                          <div><dt className="inline">Người công bố </dt><dd className="inline break-words">{policy.publishedBy ?? '—'}</dd></div>
                        </dl>
                      ) : null}
                      <h3 className="break-words font-medium">{policy.title}</h3>
                      <p className="whitespace-pre-wrap break-words text-sm">{policy.content}</p>
                    </>
                  )}
                  {capabilities.data?.canPublish && policy.status !== 'ARCHIVED' ? (
                    <div className="flex flex-wrap gap-2 border-t border-gray-200 pt-3">
                      {policy.status === 'DRAFT' ? (
                        <Button
                          variant="secondary"
                          type="button"
                          disabled={!capabilities.data.publicationEnabled || changeStatus.isPending}
                          onClick={() => setReview(policy)}
                        >
                          Công bố bản đã lưu
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        type="button"
                        disabled={changeStatus.isPending}
                        onClick={() => changeStatus.mutate({ current: policy, action: 'archive' })}
                      >
                        Lưu trữ
                      </Button>
                    </div>
                  ) : null}
                  {changeStatus.isError ? (
                    <p role="alert">{errorMessage(changeStatus.error)}</p>
                  ) : null}
                  {review &&
                    capabilities.isSuccess &&
                    capabilities.data.canPublish &&
                    capabilities.data.publicationEnabled && (
                      <Modal
                        open
                        title="Xác nhận công bố chính sách"
                        size="xl"
                        onClose={() => setReview(undefined)}
                        closeDisabled={changeStatus.isPending}
                        footer={
                          <>
                            <Button
                              variant="secondary"
                              onClick={() => setReview(undefined)}
                              disabled={changeStatus.isPending}
                            >
                              Hủy
                            </Button>
                            <Button
                              disabled={
                                changeStatus.isPending ||
                                capabilities.isFetching ||
                                review.revision !== policy.revision
                              }
                              onClick={() => {
                                void capabilities.refetch().then((fresh) => {
                                  setReview(undefined);
                                  if (
                                    fresh.isSuccess &&
                                    fresh.data.canPublish &&
                                    fresh.data.publicationEnabled
                                  )
                                    changeStatus.mutate({ current: review, action: 'publish' });
                                });
                              }}
                            >
                              Xác nhận công bố
                            </Button>
                          </>
                        }
                      >
                        <div className="space-y-3 [overflow-wrap:anywhere]">
                          <p>
                            Bản đã lưu {review.version} · Lần sửa {review.revision} ·{' '}
                            {dateFormat.format(new Date(review.effectiveFrom))}
                          </p>
                          <h3 className="font-semibold">{review.title}</h3>
                          <p className="whitespace-pre-wrap">{review.content}</p>
                          <p>
                            Chính sách sẽ áp dụng theo thời điểm hiệu lực. Thay đổi chưa lưu không
                            được công bố. Đơn hàng cũ giữ nguyên chính sách đã ghi nhận.
                          </p>
                          {review.revision !== policy.revision && (
                            <p role="alert">Phiên bản đã thay đổi. Đóng và xem lại.</p>
                          )}
                        </div>
                      </Modal>
                    )}
                  <History key={policy.version} version={policy.version} />
                </>
              ) : null}
            </section>
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
}
