import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { Button } from '@/shared/components/ui/Button';
import { AppError } from '@/shared/types/api.types';
import type { OrderReturn } from '../services/orderReturnService';
import {
  abandonReturnDocumentUpload, attachReturnDocument, deleteReturnDocument, downloadReturnDocument,
  getReturnDocumentUpload, isReturnPdf, listReturnDocuments, uploadReturnDocument, type ReturnDocument,
  type ReturnDocumentUpload,
} from '../services/returnDocumentService';
import { returnError } from './returnDisplay';

const uploadStateLabel: Record<ReturnDocumentUpload['state'], string> = {
  UPLOADING: 'Đang tải lên',
  PENDING_SCAN: 'Đang chờ kiểm tra an toàn',
  AVAILABLE: 'Đã kiểm tra an toàn, có thể đính kèm',
  QUARANTINED: 'Tệp đã bị cách ly, không thể đính kèm',
  DELETE_PENDING: 'Đang thu hồi tệp',
  DELETED: 'Tệp không còn khả dụng',
};

export function ReturnDocumentsPanel({ entry, canWrite, onForbidden }: {
  entry: OrderReturn; canWrite: boolean; onForbidden: () => void;
}) {
  const queryClient = useQueryClient();
  const { confirm } = useConfirmDialog();
  const key = ['return-documents', entry.orderId, entry.id] as const;
  const [page, setPage] = useState(0);
  const [file, setFile] = useState<File>();
  const [replaces, setReplaces] = useState<ReturnDocument>();
  const [upload, setUpload] = useState<ReturnDocumentUpload>();
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [manualScanAfter, setManualScanAfter] = useState(0);
  const operation = useRef<AbortController>();
  const requestKey = useRef('');
  const input = useRef<HTMLInputElement>(null);
  const pendingConfirm = useRef(false);

  useEffect(() => () => operation.current?.abort(), []);
  const list = useQuery({ queryKey: [...key, page],
    queryFn: ({ signal }) => listReturnDocuments(entry, page, signal), retry: false, gcTime: 0 });
  const documentsDenied = list.error instanceof AppError && list.error.code === 'FORBIDDEN';
  useEffect(() => {
    if (documentsDenied) onForbidden();
  }, [documentsDenied, onForbidden]);
  const status = useQuery({
    queryKey: [...key, 'upload', upload?.assetId],
    queryFn: ({ signal }) => getReturnDocumentUpload(entry, upload!.assetId, signal),
    enabled: canWrite && upload?.state === 'PENDING_SCAN',
    refetchInterval: (query) => (
      Date.now() < manualScanAfter && !query.state.error && (query.state.data?.state ?? upload?.state) === 'PENDING_SCAN'
        ? 2000 : false
    ),
    retry: false,
    gcTime: 0,
  });
  const current = status.data ?? upload;

  function failure(cause: unknown) {
    if (cause instanceof AppError && cause.code === 'FORBIDDEN') onForbidden();
    setError(cause instanceof AppError ? returnError(cause) : 'Tệp chưa được xác nhận. Kiểm tra lại trước khi thử.');
  }

  function reset() {
    setFile(undefined);
    setUpload(undefined);
    setReplaces(undefined);
    setProgress('');
    requestKey.current = '';
    if (input.current) input.current.value = '';
  }

  const command = useMutation({
    mutationFn: async (action: { kind: 'attach' | 'delete' | 'abandon'; id: string }) => {
      if (action.kind === 'attach') await attachReturnDocument(entry, action.id, replaces?.assetId);
      else if (action.kind === 'delete') await deleteReturnDocument(entry, action.id);
      else await abandonReturnDocumentUpload(entry, action.id);
    },
    onSuccess: async (_, action) => {
      if (action.kind !== 'delete') reset();
      await queryClient.invalidateQueries({ queryKey: key });
    },
    onError: failure,
  });
  const busy = transferBusy || command.isPending;

  async function execute(kind: 'attach' | 'delete' | 'abandon', id: string, filename: string) {
    if (!canWrite || busy || pendingConfirm.current) return;
    if (kind === 'attach' && current?.state !== 'AVAILABLE') return;
    pendingConfirm.current = true;
    try {
      const title = kind === 'attach' ? (replaces ? 'Thay thế chứng từ?' : 'Đính kèm chứng từ?')
        : kind === 'delete' ? 'Thu hồi chứng từ?' : 'Hủy lượt tải tệp?';
      const accepted = await confirm({
        title, description: filename, confirmLabel: 'Xác nhận', cancelLabel: 'Quay lại',
        variant: kind === 'attach' && !replaces ? 'default' : 'destructive',
      });
      if (!accepted) return;
      setError('');
      await command.mutateAsync({ kind, id }).catch(() => undefined);
    } finally { pendingConfirm.current = false; }
  }

  async function start() {
    if (!file || !canWrite || busy || operation.current) return;
    if (!globalThis.isSecureContext || !crypto.subtle || !crypto.randomUUID) {
      setError('Cần trang HTTPS và trình duyệt hỗ trợ kiểm tra an toàn tệp.');
      return;
    }
    const controller = new AbortController();
    operation.current = controller;
    setTransferBusy(true);
    setError('');
    try {
      if (!requestKey.current) requestKey.current = crypto.randomUUID();
      setUpload(await uploadReturnDocument(entry, file, requestKey.current, controller.signal,
        (done, total) => setProgress(`Đã tải ${done}/${total} phần`), setUpload));
      setManualScanAfter(Date.now() + 60_000);
    } catch (cause) {
      if (!controller.signal.aborted) failure(cause);
    } finally {
      operation.current = undefined;
      if (!controller.signal.aborted) setTransferBusy(false);
    }
  }

  async function download(document: ReturnDocument) {
    if (busy || operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setTransferBusy(true);
    setError('');
    try {
      const bytes = await downloadReturnDocument(entry, document, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(bytes);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.filename;
      link.rel = 'noreferrer';
      window.document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      if (!controller.signal.aborted) failure(cause);
    } finally {
      operation.current = undefined;
      if (!controller.signal.aborted) setTransferBusy(false);
    }
  }

  return (
    <section className="min-w-0 space-y-3 border-t pt-3" aria-label="Chứng từ PDF">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Chứng từ PDF</h3>
        <p className="text-xs text-gray-600">Chỉ tải từ hồ sơ được cấp quyền.</p>
      </div>
      {list.isPending && <p role="status" className="text-sm">Đang tải chứng từ…</p>}
      {list.isError && <div className="space-y-1 text-sm" role="alert">
        <p>{returnError(list.error)}</p><Button variant="secondary" onClick={() => void list.refetch()}>Tải lại chứng từ</Button>
      </div>}
      {list.isSuccess && (list.data.items.length > 0 ? (
        <ul className="divide-y rounded-md border px-3">
          {list.data.items.map((document) => (
            <li key={document.assetId} className="space-y-1 py-2 text-sm [overflow-wrap:anywhere]">
              <p className="font-medium">{document.filename}</p>
              <p className="text-xs text-gray-600">{Math.ceil(document.sizeBytes / 1024).toLocaleString('vi-VN')} KiB</p>
              <div className="flex flex-wrap gap-1">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void download(document)}>Tải PDF</Button>
                {canWrite && !upload && (
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => {
                    reset();
                    setReplaces(document);
                    input.current?.focus();
                  }}>Thay thế</Button>
                )}
                {canWrite && (
                  <Button variant="ghost" size="sm" disabled={busy || replaces?.assetId === document.assetId}
                    onClick={() => void execute('delete', document.assetId, document.filename)}>Thu hồi</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm">Không có chứng từ trên trang này.</p>)}
      {list.isSuccess && (list.data.hasPrevious || list.data.hasNext || page > 0) && (
        <nav aria-label="Phân trang chứng từ" className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" disabled={busy || page === 0} onClick={() => setPage((n) => n - 1)}>Trang trước</Button>
          <span className="text-sm">Trang {page + 1}</span>
          <Button size="sm" variant="secondary" disabled={busy || !list.data.hasNext} onClick={() => setPage((n) => n + 1)}>Trang sau</Button>
        </nav>
      )}
      {canWrite && !list.isError && (
        <div className="min-w-0 space-y-2 rounded-md border p-3">
          <p className="text-sm [overflow-wrap:anywhere]">
            {replaces ? `Thay thế ${replaces.filename}` : 'Thêm chứng từ'} · PDF tối đa 20 MiB.
          </p>
          <input ref={input} type="file" accept="application/pdf,.pdf" aria-label="Chọn chứng từ PDF"
            className="block w-full min-w-0 text-sm" disabled={Boolean(upload) || busy} onChange={(event) => {
              const selected = event.target.files?.[0];
              setProgress('');
              requestKey.current = '';
              const valid = !!selected && isReturnPdf(selected);
              setFile(valid ? selected : undefined);
              setError(selected && !valid ? 'Chọn tệp PDF hợp lệ, tối đa 20 MiB.' : '');
            }} />
          {current && <p role="status" className="text-sm">{uploadStateLabel[current.state]}</p>}
          {progress ? <p className="text-xs" aria-live="polite">{progress}</p> : null}
          <div className="flex flex-wrap gap-2">
            {file && (!current || current.state === 'UPLOADING') && (
              <Button disabled={busy} onClick={() => void start()}>{upload ? 'Tiếp tục tải' : 'Tải lên để kiểm tra'}</Button>
            )}
            {current?.state === 'PENDING_SCAN' && (
              <Button variant="secondary" disabled={busy || status.isFetching}
                onClick={() => void status.refetch()}>Kiểm tra trạng thái</Button>
            )}
            {current?.state === 'AVAILABLE' && (
              <Button disabled={busy} onClick={() => void execute('attach', current.assetId, file?.name ?? 'Chứng từ PDF')}>
                {replaces ? 'Thay chứng từ' : 'Đính kèm'}
              </Button>
            )}
            {current && current.state !== 'DELETED' && (
              <Button variant="secondary" disabled={busy}
                onClick={() => void execute('abandon', current.assetId, file?.name ?? 'Chứng từ PDF')}>Hủy lượt tải</Button>
            )}
            {((replaces && !current) || current?.state === 'DELETED') && (
              <Button variant="secondary" disabled={busy} onClick={reset}>Bỏ lựa chọn</Button>
            )}
          </div>
        </div>
      )}
      {(error || status.isError) && <p className="text-sm text-danger-700" role="alert">{error || returnError(status.error)}</p>}
    </section>
  );
}
