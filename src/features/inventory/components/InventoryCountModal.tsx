import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { useInventoryCountActions, useInventoryCountJob } from '../hooks/useInventoryCount';
import type { InventoryCountJob } from '../types/inventoryExcel.types';
import {
  getInventoryExcelActor,
  isInventoryExcelForbidden,
  saveInventoryWorkbook,
} from '../utils/inventoryExcel';
import { InventoryCountPreview } from './InventoryCountPreview';

const STATUS_LABELS: Record<InventoryCountJob['status'], string> = {
  QUEUED: 'Đang kiểm tra tệp…',
  READY: 'Sẵn sàng xác nhận',
  INVALID: 'Bản xem trước có lỗi',
  COMMITTED: 'Đã áp dụng kiểm kê',
  CONFLICT: 'Tồn kho đã thay đổi từ lúc xem trước',
  FAILED: 'Xem trước thất bại',
};

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

interface InventoryCountModalProps {
  actor: string | null;
  allowed: boolean;
  batchId: string | null;
  onBatchChange: (batchId: string) => void;
  onClose: () => void;
  onRefreshAccess: () => Promise<unknown>;
  onOpenExport?: () => void;
}

export function InventoryCountModal({
  actor,
  allowed,
  batchId,
  onBatchChange,
  onClose,
  onRefreshAccess,
  onOpenExport,
}: InventoryCountModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [jobInput, setJobInput] = useState('');
  const [error, setError] = useState<string>();
  const [accessLost, setAccessLost] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const inFlight = useRef(false);
  const validBatchId = batchId && UUID.test(batchId) ? batchId : null;
  const status = useInventoryCountJob(actor, validBatchId, allowed && !accessLost);
  const { upload, commit, download } = useInventoryCountActions(actor);
  const job = status.isSuccess ? status.data : undefined;
  const hasPreview = job && job.status !== 'QUEUED' && job.status !== 'FAILED';
  const busy = upload.isPending || commit.isPending || download.isPending || checkingAccess;

  const handleForbidden = useCallback(() => {
    setAccessLost(true);
    setFile(null);
    void onRefreshAccess();
  }, [onRefreshAccess]);

  const statusForbidden = isInventoryExcelForbidden(status.error);
  useEffect(() => {
    if (statusForbidden) handleForbidden();
  }, [handleForbidden, statusForbidden]);

  const close = useCallback(() => {
    if (!inFlight.current) onClose();
  }, [onClose]);

  const run = async (
    action: () => Promise<unknown>,
    onFailure: (cause: unknown) => Promise<void> | void,
  ) => {
    if (inFlight.current || !allowed || accessLost) return;
    inFlight.current = true;
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      if (isInventoryExcelForbidden(cause)) {
        handleForbidden();
      } else {
        await onFailure(cause);
      }
    } finally {
      inFlight.current = false;
    }
  };

  const preview = (selectedFile: File) =>
    run(
      async () => {
        const uploaded = await upload.mutateAsync(selectedFile);
        if (actor === getInventoryExcelActor(useAuthStore.getState().user)) {
          onBatchChange(uploaded.batchId);
        }
      },
      (cause) => {
        setError(
          cause instanceof AppError ? cause.message : 'Could not upload the workbook. Try again.',
        );
      },
    );

  const confirm = (reviewedJob: InventoryCountJob) =>
    run(
      () => commit.mutateAsync(reviewedJob),
      async () => {
        const latest = await status.refetch();
        if (latest.data?.status === 'CONFLICT' || latest.data?.status === 'COMMITTED') return;
        setError(
          latest.isSuccess && latest.data.previewToken !== reviewedJob.previewToken
            ? 'The preview changed. Review the latest rows before confirming.'
            : 'Confirmation could not be verified. Check the job status before retrying.',
        );
      },
    );

  const downloadResult = (id: string) =>
    run(
      async () => {
        const workbook = await download.mutateAsync(id);
        if (actor === getInventoryExcelActor(useAuthStore.getState().user)) {
          saveInventoryWorkbook(workbook);
        }
      },
      () => setError('Could not download the result workbook. Refresh the job and try again.'),
    );

  const refresh = async () => {
    setError(undefined);
    setCheckingAccess(true);
    try {
      await onRefreshAccess();
      setAccessLost(false);
      if (validBatchId && allowed && !accessLost) await status.refetch();
    } finally {
      setCheckingAccess(false);
    }
  };

  const unavailable = !allowed || accessLost;

  return (
    <Modal
      open
      onClose={close}
      size="full"
      title="Kiểm kê XLSX"
    >
      {unavailable ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm">
            Bạn cần quyền ghi tồn kho để nhập kiểm kê.
          </p>
          <Button variant="secondary" isLoading={checkingAccess} onClick={() => void refresh()}>
            Kiểm tra lại quyền
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (file && job?.status !== 'QUEUED') void preview(file);
            }}
          >
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              Tệp kiểm kê (.xlsx, tối đa 10 MiB)
              <input
                className="max-w-full rounded-md border border-gray-300 p-1 text-sm"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={busy || job?.status === 'QUEUED'}
                onChange={(event) => {
                  const next = event.target.files?.[0] ?? null;
                  if (
                    next &&
                    (!/\.xlsx$/i.test(next.name) || !next.size || next.size > MAX_UPLOAD_BYTES)
                  ) {
                    setError('Chọn tệp XLSX có dữ liệu, tối đa 10 MiB.');
                    setFile(null);
                    event.target.value = '';
                    return;
                  }
                  setError(undefined);
                  setFile(next);
                }}
              />
            </label>
            <Button
              type="submit"
              disabled={!file || busy || job?.status === 'QUEUED'}
              isLoading={upload.isPending}
            >
              {job?.status === 'FAILED' || job?.status === 'INVALID' || job?.status === 'CONFLICT'
                ? 'Xem trước lại'
                : 'Tải lên và xem trước'}
            </Button>
          </form>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!UUID.test(jobInput.trim())) {
                setError('Nhập ID lô kiểm kê hợp lệ.');
                return;
              }
              setError(undefined);
              onBatchChange(jobInput.trim().toLowerCase());
            }}
          >
            <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
              ID lô kiểm kê
              <input
                className="w-72 max-w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                value={jobInput}
                onChange={(event) => setJobInput(event.target.value)}
                disabled={busy}
              />
            </label>
            <Button type="submit" variant="secondary" disabled={busy || !jobInput.trim()}>
              Mở lô
            </Button>
          </form>
          {error && (
            <p role="alert" className="text-sm text-danger-700">
              {error}
            </p>
          )}
          {batchId && !validBatchId && (
            <p role="alert" className="text-sm text-danger-700">
              Liên kết chứa ID lô không hợp lệ.
            </p>
          )}
          {validBatchId && (
            <section
              aria-label="Trạng thái lô kiểm kê"
              className="space-y-3 border-t border-gray-200 pt-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h3 role="status" className="font-semibold">
                    {job
                      ? STATUS_LABELS[job.status]
                      : status.isError
                        ? 'Không tải được lô'
                        : 'Đang tải lô…'}
                  </h3>
                  <p className="break-all font-mono text-xs text-gray-600">{validBatchId}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy || status.isFetching}
                  onClick={() => void refresh()}
                >
                  Tải lại trạng thái
                </Button>
              </div>
              {status.isError && (
                <p role="alert" className="text-sm text-danger-700">
                  {status.error instanceof AppError && status.error.code === 'NOT_FOUND'
                    ? 'Không tìm thấy lô trong phạm vi tài khoản của bạn.'
                    : 'Không thể tải trạng thái lô. Vui lòng tải lại.'}
                </p>
              )}
              {job?.status === 'INVALID' && (
                <p className="text-sm">
                  Sửa các lỗi trong báo cáo và tải lại tệp. Nếu số tồn đã cũ, hãy xuất tệp mới.
                </p>
              )}
              {job?.status === 'CONFLICT' && (
                <div className="space-y-2 text-sm">
                  <p>
                    Tải báo cáo lỗi, xuất số tồn hiện tại và xem trước lại trước khi xác nhận.
                  </p>
                  {onOpenExport && (
                    <Button variant="secondary" size="sm" disabled={busy} onClick={onOpenExport}>
                      Mở chức năng xuất Excel
                    </Button>
                  )}
                </div>
              )}
              {job?.status === 'FAILED' && (
                <p className="text-sm">
                  {job.failureCode === 'FORBIDDEN'
                    ? 'Quyền xem trước đã thay đổi. Khi có lại quyền, hãy tải tệp lên lại.'
                    : 'Tải lại tệp để xem trước.'}
                </p>
              )}
              {hasPreview && (
                <InventoryCountPreview
                  key={`${job.batchId}:${job.previewToken}:${job.status}`}
                  actor={actor}
                  job={job}
                  onForbidden={handleForbidden}
                  actions={(canReview) => (
                    <div className="flex flex-wrap justify-end gap-3">
                      <Button
                        variant="secondary"
                        disabled={busy}
                        isLoading={download.isPending}
                        onClick={() => void downloadResult(job.batchId)}
                      >
                        {job.status === 'INVALID' || job.status === 'CONFLICT'
                          ? 'Tải báo cáo lỗi'
                          : 'Tải tệp kết quả'}
                      </Button>
                      {job.status === 'READY' && (
                        <Button
                          disabled={busy || status.isFetching || !canReview}
                          isLoading={commit.isPending}
                          onClick={() => void confirm(job)}
                        >
                          Xác nhận kiểm kê
                        </Button>
                      )}
                    </div>
                  )}
                />
              )}
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
