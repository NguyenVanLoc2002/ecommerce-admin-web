import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { cn } from '@/shared/utils/cn';
import { useInventoryCountActions, useInventoryCountJob } from '../hooks/useInventoryCount';
import { useInventoryExport } from '../hooks/useInventoryExport';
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
  FAILED: 'Không tạo được bản xem trước',
};

const STEPS = ['Chuẩn bị', 'Tải tệp và kiểm tra', 'Xem trước', 'Xác nhận và kết quả'];
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
type CountStep = 1 | 2 | 3 | 4;

function previewKey(job: InventoryCountJob) {
  return JSON.stringify([job.batchId, job.previewToken]);
}

function isFinished(job: InventoryCountJob | undefined) {
  return job?.status === 'COMMITTED' || job?.status === 'CONFLICT';
}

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
  const [step, setStep] = useState<CountStep>(batchId ? 3 : 1);
  const [reviewed, setReviewed] = useState<string>();
  const [file, setFile] = useState<File | null>(null);
  const [jobInput, setJobInput] = useState('');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string>();
  const [accessLost, setAccessLost] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const inFlight = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const stepFocus = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef<CountStep>(step);
  const validBatchId = batchId && UUID.test(batchId) ? batchId : null;
  const status = useInventoryCountJob(actor, validBatchId, allowed && !accessLost);
  const { upload, commit, download } = useInventoryCountActions(actor);
  const template = useInventoryExport();
  const job = status.isSuccess ? status.data : undefined;
  const ready = job?.status === 'READY';
  const finished = isFinished(job);
  const currentStep =
    step >= 3 && finished ? 4 : step === 4 && (!ready || reviewed !== previewKey(job)) ? 3 : step;
  const hasPreview = job && job.status !== 'QUEUED' && job.status !== 'FAILED';
  const busy =
    upload.isPending || commit.isPending || download.isPending || template.isPending ||
    checkingAccess || reconciling;
  const unavailable = !allowed || accessLost;

  useEffect(() => {
    if (previousStep.current === currentStep) return;
    previousStep.current = currentStep;
    stepFocus.current?.focus();
  }, [currentStep]);

  const handleForbidden = useCallback(() => {
    setAccessLost(true);
    setFile(null);
    setReviewed(undefined);
    void onRefreshAccess();
  }, [onRefreshAccess]);

  const statusForbidden = isInventoryExcelForbidden(status.error);
  useEffect(() => {
    if (statusForbidden) handleForbidden();
  }, [handleForbidden, statusForbidden]);

  const close = useCallback(() => {
    if (!inFlight.current && !checkingAccess) onClose();
  }, [checkingAccess, onClose]);

  const run = async (
    action: () => Promise<unknown>,
    onFailure: (cause: unknown) => Promise<void> | void,
  ) => {
    if (inFlight.current || unavailable) return;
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

  const downloadTemplate = async () => {
    if (inFlight.current || unavailable || !onOpenExport) return;
    inFlight.current = true;
    setError(undefined);
    try {
      const workbook = await template.mutateAsync({ mode: 'TEMPLATE' });
      if (actor === getInventoryExcelActor(useAuthStore.getState().user)) {
        saveInventoryWorkbook(workbook);
      }
    } catch (cause) {
      if (isInventoryExcelForbidden(cause)) {
        void onRefreshAccess();
        setError('Bạn không còn quyền tải tệp mẫu. Quyền nhập kiểm kê được kiểm tra riêng.');
      } else {
        setError('Không tải được tệp mẫu. Vui lòng thử lại.');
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
          setReviewed(undefined);
          onBatchChange(uploaded.batchId);
          setFile(null);
          setStep(3);
        }
      },
      (cause) => setError(
        cause instanceof AppError && cause.code === 'VALIDATION_ERROR'
          ? 'Workbook không hợp lệ. Hãy dùng bản xuất mới, giữ nguyên trang tính và tiêu đề cột.'
          : cause instanceof AppError && cause.code === 'CONFLICT'
            ? 'Lô đang xử lý hoặc đã áp dụng. Mở lô đã có để kiểm tra hoặc xuất tệp mới.'
            : 'Không thể kiểm tra tệp. Hãy kiểm tra định dạng và thử lại.',
      ),
    );

  const confirm = (reviewedJob: InventoryCountJob) =>
    run(
      async () => {
        if (reviewed === previewKey(reviewedJob) && !status.isFetching) {
          await commit.mutateAsync(reviewedJob);
        }
      },
      async () => {
        setReconciling(true);
        setReviewed(undefined);
        try {
          const latest = await status.refetch();
          if (isInventoryExcelForbidden(latest.error)) {
            handleForbidden();
            return;
          }
          if (latest.isSuccess && isFinished(latest.data)) return;
          setStep(3);
          setError(latest.isSuccess && latest.data.previewToken !== reviewedJob.previewToken
            ? 'Bản xem trước đã thay đổi. Hãy xem lại các dòng trước khi xác nhận.'
            : latest.isSuccess
              ? 'Chưa có xác nhận ghi nhận. Hãy kiểm tra lô và xem lại trước khi thử lại.'
              : 'Chưa xác định được kết quả ghi nhận. Tải lại trạng thái lô trước khi thử lại.');
        } finally {
          setReconciling(false);
        }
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
      () => setError('Không tải được báo cáo. Hãy tải lại trạng thái lô và thử lại.'),
    );

  const refresh = async () => {
    if (busy) return;
    setError(undefined);
    setCheckingAccess(true);
    try {
      await onRefreshAccess();
      setAccessLost(false);
      if (validBatchId && allowed && !accessLost) await status.refetch();
    } catch {
      setError('Không kiểm tra lại được quyền truy cập. Vui lòng thử lại.');
    } finally {
      setCheckingAccess(false);
    }
  };

  const prepareUpload = () => {
    setError(undefined);
    setReviewed(undefined);
    setFile(null);
    setStep(2);
  };

  const showJob = (id: string) => {
    if (inFlight.current || busy) return;
    const normalized = id.trim().toLowerCase();
    if (!UUID.test(normalized)) {
      setError('Nhập ID lô kiểm kê hợp lệ.');
      return;
    }
    setError(undefined);
    setReviewed(undefined);
    onBatchChange(normalized);
    setStep(3);
  };

  const footer = (
    <div className="flex flex-wrap justify-between gap-2">
      <Button variant="secondary" disabled={busy} onClick={close}>Đóng</Button>
      {!unavailable && (
        <div className="flex flex-wrap justify-end gap-2">
          {(currentStep === 2 || (currentStep === 1 && opening) || (currentStep === 4 && ready)) && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setError(undefined);
                setReviewed(undefined);
                if (currentStep === 1) setOpening(false);
                else setStep(currentStep === 2 ? 1 : 3);
              }}
            >
              Quay lại
            </Button>
          )}
          {currentStep === 1 && (opening ? (
            <Button type="submit" form="open-inventory-count" disabled={busy || !jobInput.trim()}>
              Mở lô
            </Button>
          ) : (
            <Button onClick={prepareUpload}>Tiếp tục tải tệp</Button>
          ))}
          {currentStep === 2 && (
            <Button
              onClick={() => { if (file) void preview(file); }}
              disabled={busy || !file}
              isLoading={upload.isPending}
            >
              {upload.isPending ? 'Đang tải tệp…' : 'Tải tệp và xem trước'}
            </Button>
          )}
          {currentStep >= 3 && hasPreview && job.status !== 'READY' && (
            <Button
              variant="secondary"
              disabled={busy}
              isLoading={download.isPending}
              onClick={() => void downloadResult(job.batchId)}
            >
              {job.status === 'COMMITTED' ? 'Tải tệp kết quả' : 'Tải báo cáo lỗi'}
            </Button>
          )}
          {currentStep >= 3 && !ready && job?.status !== 'QUEUED' &&
            (job || status.isError || !validBatchId) && (
              <Button disabled={busy} onClick={prepareUpload}>Kiểm tra tệp khác</Button>
            )}
          {currentStep === 4 && ready && (
            <Button
              disabled={busy || status.isFetching || reviewed !== previewKey(job)}
              isLoading={commit.isPending || reconciling}
              onClick={() => void confirm(job)}
            >
              Xác nhận kiểm kê
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Modal
      open
      onClose={close}
      closeDisabled={busy}
      closeOnBackdropClick={!busy}
      size="full"
      title="Kiểm kê tồn kho bằng XLSX"
      footer={footer}
    >
      {unavailable ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-sm">Bạn cần quyền ghi tồn kho để nhập kiểm kê.</p>
          <Button variant="secondary" isLoading={checkingAccess} onClick={() => void refresh()}>
            Kiểm tra lại quyền
          </Button>
        </div>
      ) : (
        <div className="min-w-0 space-y-4" data-frame="IND-EX-OVL-023">
          <ol aria-label="Tiến độ kiểm kê" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((label, index) => (
              <li
                key={label}
                aria-current={currentStep === index + 1 ? 'step' : undefined}
                className={cn(
                  'flex min-w-0 items-center gap-2 rounded-md border px-2 py-2 text-xs font-medium sm:text-sm',
                  currentStep === index + 1
                    ? 'border-primary-300 bg-primary-50 text-primary-800'
                    : 'border-gray-200 text-gray-600',
                )}
              >
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-white">
                  {currentStep > index + 1 ? <Check className="size-4" /> : index + 1}
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ol>

          {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}

          {currentStep === 1 && (
            <section className="space-y-3">
              <h3 ref={stepFocus} tabIndex={-1} className="font-semibold">
                {opening ? 'Mở lô kiểm kê đã có' : 'Chuẩn bị workbook'}
              </h3>
              {opening ? (
                <form
                  id="open-inventory-count"
                  className="space-y-2"
                  onSubmit={(event) => { event.preventDefault(); showJob(jobInput); }}
                >
                  <p className="text-sm text-gray-700">
                    Nhập ID lô để xem lại tiến độ hoặc tải kết quả trong phạm vi tài khoản hiện tại.
                  </p>
                  <label className="flex max-w-md flex-col gap-1 text-sm font-medium">
                    ID lô kiểm kê
                    <input
                      className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                      value={jobInput}
                      onChange={(event) => setJobInput(event.target.value)}
                      disabled={busy}
                    />
                  </label>
                </form>
              ) : (
                <>
                  <p className="text-sm text-gray-700">
                    Dùng tệp xuất tồn kho để kiểm kê số liệu hiện tại, hoặc tải tệp mẫu để xem cấu trúc.
                    Điền <code>counted_on_hand</code> và lý do cho dòng có chênh lệch. Giữ nguyên mã lô,
                    định danh dòng, SKU, mã kho, phiên bản tồn và tiêu đề cột.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {onOpenExport && (
                      <>
                        <Button
                          variant="secondary"
                          leftIcon={<Download className="size-4" />}
                          disabled={busy}
                          onClick={onOpenExport}
                        >
                          Mở xuất tồn kho
                        </Button>
                        <Button
                          variant="secondary"
                          leftIcon={<Download className="size-4" />}
                          disabled={busy}
                          isLoading={template.isPending}
                          onClick={() => void downloadTemplate()}
                        >
                          Tải tệp mẫu XLSX
                        </Button>
                      </>
                    )}
                    <Button variant="secondary" disabled={busy} onClick={() => setOpening(true)}>
                      Mở lô kiểm kê đã có
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}

          {currentStep === 2 && (
            <section className="space-y-3">
              <h3 ref={stepFocus} tabIndex={-1} className="font-semibold">Tải tệp kiểm kê</h3>
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-gray-300 p-4">
                <FileSpreadsheet aria-hidden="true" className="size-6 shrink-0 text-primary-700" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium [overflow-wrap:anywhere]">{file?.name || 'Workbook kiểm kê XLSX'}</p>
                  <p className="text-gray-600">Định dạng .xlsx · tối đa 10 MiB và 10.000 dòng.</p>
                </div>
                <input
                  ref={inputRef}
                  className="sr-only"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  aria-label="Tệp kiểm kê XLSX"
                  tabIndex={-1}
                  disabled={busy}
                  onChange={(event) => {
                    const next = event.target.files?.[0] ?? null;
                    setError(undefined);
                    if (next && (!/\.xlsx$/i.test(next.name) || !next.size || next.size > MAX_UPLOAD_BYTES)) {
                      setError('Chọn tệp XLSX có dữ liệu, tối đa 10 MiB.');
                      setFile(null);
                    } else {
                      setFile(next);
                    }
                    event.target.value = '';
                  }}
                />
                <Button
                  variant="secondary"
                  leftIcon={<Upload className="size-4" />}
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                >
                  {file ? 'Đổi tệp' : 'Chọn tệp XLSX'}
                </Button>
              </div>
              <p className="text-sm text-gray-600">
                Hệ thống chỉ kiểm tra dữ liệu ở bước này, chưa thay đổi số tồn thực tế.
              </p>
            </section>
          )}

          {currentStep >= 3 && (
            <section aria-label="Trạng thái lô kiểm kê" className="min-w-0 space-y-3">
              <h3 ref={stepFocus} tabIndex={-1} className="font-semibold">
                {currentStep === 3 ? 'Xem trước kết quả kiểm kê' : 'Xác nhận và kết quả'}
              </h3>
              {!validBatchId ? (
                <p role="alert" className="text-sm text-danger-700">Liên kết chứa ID lô không hợp lệ.</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p role="status" className="text-sm font-semibold">
                        {job ? STATUS_LABELS[job.status] : status.isError ? 'Không tải được lô' : 'Đang tải lô…'}
                      </p>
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
                    <p className="text-sm">Chưa ghi tồn. Sửa các dòng lỗi trong báo cáo rồi tải lại tệp.</p>
                  )}
                  {job?.status === 'CONFLICT' && (
                    <div className="space-y-2 text-sm">
                      <p>Không có dòng nào được ghi. Xuất số tồn mới rồi xem trước lại.</p>
                      {onOpenExport && (
                        <Button variant="secondary" size="sm" disabled={busy} onClick={onOpenExport}>
                          Mở xuất tồn kho
                        </Button>
                      )}
                    </div>
                  )}
                  {job?.status === 'FAILED' && (
                    <p className="text-sm">
                      {job.failureCode === 'FORBIDDEN'
                        ? 'Quyền xem trước đã thay đổi. Khi có lại quyền, hãy tải tệp lên lại.'
                        : 'Không thể kiểm tra workbook. Kiểm tra tệp rồi thử lại.'}
                    </p>
                  )}
                  {ready && currentStep === 3 && (
                    <p className="text-sm text-gray-600">Chưa ghi tồn. Kiểm tra các dòng rồi chuyển sang bước xác nhận.</p>
                  )}
                  {ready && currentStep === 4 && (
                    <p className="rounded-md border border-primary-200 bg-primary-50 p-3 text-sm text-primary-900">
                      Xác nhận áp dụng toàn bộ lô? Hệ thống sẽ kiểm lại phiên bản tồn, quyền và lượng đang giữ.
                      Dòng không đổi không tạo biến động.
                    </p>
                  )}
                  {hasPreview && (
                    <InventoryCountPreview
                      key={JSON.stringify([job.batchId, job.previewToken, job.status])}
                      actor={actor}
                      job={job}
                      onForbidden={handleForbidden}
                      actions={(canReview) => (
                        ready && currentStep === 3 ? (
                          <div className="flex justify-end">
                            <Button
                              disabled={busy || status.isFetching || !canReview}
                              onClick={() => {
                                setReviewed(previewKey(job));
                                setStep(4);
                              }}
                            >
                              Xem lại lô kiểm kê
                            </Button>
                          </div>
                        ) : null
                      )}
                    />
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
