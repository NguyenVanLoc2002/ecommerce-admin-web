import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { Textarea } from '@/shared/components/ui/Textarea';
import {
  actionLabels,
  compareMoney,
  decimalMoney,
  reasonLabels,
  evidenceSourceLabels,
  evidenceSourceLabel,
  evidenceTime,
  isExplicitOffsetTime,
  verificationChronologyReady,
  refundMoney,
} from './refundPresentation';
import type {
  RefundAction,
  RefundCase,
  RefundCommand,
  RefundCreate,
  RefundEligibility,
  EvidenceSource,
} from './refundCaseService';

type FormValues = {
  scope: 'partial' | 'full';
  amount: string;
  reasonCategory: RefundCreate['reasonCategory'] | '';
  reason: string;
  settlementAccount: string;
  settlementReference: string;
  settlementCurrency: string;
  settlementAmount: string;
  evidenceRef: string;
  evidenceSource: EvidenceSource | '';
  actualTransferAt: string;
  confirmed: boolean;
  confirmedCollectionBeforeTransfer: boolean;
};
const schema = z.object({
  scope: z.enum(['partial', 'full']),
  amount: z.string(),
  reasonCategory: z.enum(['', 'PREPAID_CANCELLED', 'PREPAID_ERROR', 'COD_PAID']),
  reason: z.string().trim().min(1, 'Nhập lý do nghiệp vụ.').max(500, 'Lý do tối đa 500 ký tự.'),
  settlementAccount: z.string().trim().max(100),
  settlementReference: z.string().trim().max(100),
  settlementCurrency: z.string().trim().max(3),
  settlementAmount: z.string().trim(),
  evidenceRef: z.string().trim().max(200),
  evidenceSource: z.enum([
    '',
    'BANK_TRANSFER_RECEIPT',
    'PROVIDER_TRANSACTION_RECORD',
    'SIGNED_INTERNAL_COD_RECEIPT',
  ]),
  actualTransferAt: z.string().trim().max(40),
  confirmed: z.boolean(),
  confirmedCollectionBeforeTransfer: z.boolean(),
});
interface Props {
  action: RefundAction | 'create';
  item?: RefundCase;
  eligibility?: RefundEligibility;
  paymentId: string;
  replay: boolean;
  saved?:
    | { action: 'create'; body: RefundCreate }
    | { action: RefundAction; caseId: string; body: RefundCommand };
  busy: boolean;
  onClose: () => void;
  onSubmit: (body: RefundCreate | RefundCommand) => Promise<boolean>;
}
const fieldStyle = 'min-w-0 space-y-1.5 text-sm font-medium';
function validEvidence(value: string) {
  return /^[A-Za-z][A-Za-z0-9_.:/-]{2,199}$/.test(value) && !value.includes('://');
}
function validWriteMoney(value: string) {
  return (
    decimalMoney(value) &&
    /^0*\d{1,16}(?:\.\d{0,2}0*)?$/.test(value) &&
    value.replace(/^0+/, '').split('.')[0].length <= 16
  );
}
const selectStyle =
  'block w-full min-w-0 rounded-md border border-control bg-white px-3 py-2 text-sm text-gray-900 focus-visible:ring-2 focus-visible:ring-primary-500';
export function RefundCommandDialog({
  action,
  item,
  eligibility,
  paymentId,
  replay,
  saved,
  busy,
  onClose,
  onSubmit,
}: Props) {
  const formId = useId();
  const previous = saved?.action === action ? saved.body : undefined;
  const isCreate = action === 'create';
  const showEvidence = action === 'submit-evidence';
  const showRelease = action === 'release';
  const [error, setError] = useState('');
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      scope: 'partial',
      amount: previous && 'amount' in previous ? previous.amount : '',
      reasonCategory: previous && 'reasonCategory' in previous ? previous.reasonCategory : '',
      reason: previous?.reason ?? '',
      settlementAccount:
        previous && 'settlementAccount' in previous ? (previous.settlementAccount ?? '') : '',
      settlementReference:
        previous && 'settlementReference' in previous ? (previous.settlementReference ?? '') : '',
      settlementCurrency:
        previous && 'settlementCurrency' in previous
          ? (previous.settlementCurrency ?? '')
          : (eligibility?.settlementCurrency ?? ''),
      settlementAmount:
        previous && 'settlementAmount' in previous ? (previous.settlementAmount ?? '') : '',
      evidenceRef: previous && 'evidenceRef' in previous ? (previous.evidenceRef ?? '') : '',
      evidenceSource:
        previous && 'evidenceSource' in previous ? (previous.evidenceSource ?? '') : '',
      actualTransferAt:
        previous && 'actualTransferAt' in previous ? (previous.actualTransferAt ?? '') : '',
      confirmed: false,
      confirmedCollectionBeforeTransfer: false,
    },
  });
  const scope = form.watch('scope');
  const handleSubmit = form.handleSubmit(async (v) => {
    setError('');
    if (isCreate) {
      if (!v.reasonCategory) {
        setError('Chọn tình huống nghiệp vụ trước khi gửi yêu cầu.');
        return;
      }
      const amount =
        scope === 'full' ? String(eligibility?.remainingAmount ?? '') : v.amount.trim();
      const compare = eligibility ? compareMoney(amount, eligibility.remainingAmount) : null;
      if (
        !validWriteMoney(amount) ||
        (!replay && (!eligibility?.eligible || compare == null || compare > 0))
      ) {
        setError(
          'Số tiền phải dương, tối đa 2 chữ số thập phân, trong hạn mức Backend; không tự làm tròn.',
        );
        return;
      }
      await onSubmit({ paymentId, amount, reasonCategory: v.reasonCategory, reason: v.reason });
      return;
    }
    if (!item) return;
    const body: RefundCommand = { writeVersion: item.writeVersion, reason: v.reason };
    if ((showEvidence || showRelease || action === 'verify') && !v.confirmed) {
      setError('Cần xác nhận bằng chứng độc lập cho thao tác này.');
      return;
    }
    if (showEvidence) {
      if (!v.evidenceSource || !isExplicitOffsetTime(v.actualTransferAt)) {
        setError(
          'Chọn nguồn chứng từ và nhập đúng thời điểm giao dịch thực tế với múi giờ ghi trên chứng từ.',
        );
        return;
      }
      if (
        !/^[A-Za-z][A-Za-z0-9_.-]{2,99}$/.test(v.settlementAccount) ||
        !/^[A-Za-z0-9][A-Za-z0-9_.-]{2,99}$/.test(v.settlementReference) ||
        !validEvidence(v.evidenceRef) ||
        !/^[A-Z]{3}$/.test(v.settlementCurrency) ||
        !validWriteMoney(v.settlementAmount)
      ) {
        setError(
          'Cần đầy đủ bí danh tài khoản, tham chiếu duy nhất, tiền tệ, số tiền và mã chứng từ.',
        );
        return;
      }
      if (
        !replay &&
        (!eligibility?.settlementCurrency ||
          v.settlementCurrency !== eligibility.settlementCurrency)
      ) {
        setError('Tiền tệ không khớp nguồn đã xác nhận. Không được tự quy đổi.');
        return;
      }
      Object.assign(body, {
        settlementAccount: v.settlementAccount,
        settlementReference: v.settlementReference,
        settlementCurrency: v.settlementCurrency,
        settlementAmount: v.settlementAmount,
        evidenceRef: v.evidenceRef,
        evidenceSource: v.evidenceSource,
        actualTransferAt: v.actualTransferAt,
        evidenceKind: 'SINGLE_TRANSFER' as const,
      });
    } else if (showRelease) {
      if (!validEvidence(v.evidenceRef)) {
        setError('Cần mã chứng từ xác minh không ghi nợ.');
        return;
      }
      body.evidenceRef = v.evidenceRef;
      body.confirmedNoDebit = true;
    }
    if (action === 'verify') {
      if (!replay && !verificationChronologyReady(item)) {
        setError('Không thể xác minh: thiếu bằng chứng thời gian đáng tin cậy hoặc có mâu thuẫn.');
        return;
      }
      if (!v.confirmedCollectionBeforeTransfer) {
        setError('Cần đối chiếu chứng từ gốc và xác nhận trình tự thu tiền, phê duyệt, hoàn tiền.');
        return;
      }
      body.confirmedSingleTransfer = true;
      body.confirmedCollectionBeforeTransfer = true;
    }
    await onSubmit(body);
  });
  const title = isCreate ? 'Tạo yêu cầu hoàn' : actionLabels[action];
  const amount = item
    ? refundMoney(item.amount, item.currency)
    : refundMoney(eligibility?.remainingAmount, eligibility?.currency);
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={replay ? 'Phục hồi đúng lệnh ban đầu' : title}
      closeDisabled={busy}
      closeOnBackdropClick={!busy}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" form={formId} isLoading={busy}>
            {replay ? 'Gửi lại cùng khóa' : isCreate ? 'Gửi yêu cầu' : 'Xác nhận ghi nhận'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => void handleSubmit(e)}
        className="min-w-0 space-y-4"
        autoComplete="off"
      >
        <div className="rounded-lg border border-line bg-canvas p-3 text-sm space-y-1">
          <p className="font-semibold break-words">
            Thanh toán {eligibility?.paymentCode || item?.paymentCode || '—'}
          </p>
          <p>
            {isCreate ? 'Hạn mức hiện tại' : 'Số tiền yêu cầu'}: <strong>{amount}</strong>
          </p>
          {item && <p className="break-words">Khoản hoàn: {item.refundCode}</p>}
        </div>
        {replay && (
          <p
            role="status"
            className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900"
          >
            Chỉ gửi lại đúng nội dung gốc với mã yêu cầu đã lưu, không tạo yêu cầu mới. Hãy đối
            chiếu dữ liệu và nhập lại chính xác; hệ thống từ chối nội dung khác.
          </p>
        )}
        {isCreate && (
          <>
            {!replay && (
              <label className={fieldStyle}>
                Phạm vi hoàn
                <select
                  {...form.register('scope')}
                  aria-label="Phạm vi hoàn"
                  className={selectStyle}
                >
                  <option value="partial">Một phần</option>
                  <option value="full">Toàn phần còn có thể hoàn</option>
                </select>
              </label>
            )}
            {(scope === 'partial' || replay) && (
              <label className={fieldStyle}>
                Số tiền đề nghị ({eligibility?.currency || item?.currency || 'tiền tệ nguồn'})
                <Input
                  {...form.register('amount')}
                  inputMode="decimal"
                  placeholder="Nhập số tiền dương"
                />
              </label>
            )}
            <label className={fieldStyle}>
              Tình huống
              <select
                {...form.register('reasonCategory')}
                aria-label="Tình huống"
                className={selectStyle}
              >
                <option value="" disabled>
                  Chọn tình huống
                </option>
                {Object.entries(reasonLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted">
              Gửi yêu cầu chỉ giữ hạn mức, không thực hiện chuyển tiền.
            </p>
          </>
        )}
        <label className={fieldStyle}>
          {isCreate ? 'Lý do nghiệp vụ' : 'Lý do quyết định'}
          <Textarea
            {...form.register('reason')}
            required
            maxLength={500}
            error={!!form.formState.errors.reason}
            placeholder="Nhập lý do, không nhập thông tin nhạy cảm"
          />
          {form.formState.errors.reason && (
            <span role="alert" className="text-xs text-danger-700">
              {form.formState.errors.reason.message}
            </span>
          )}
        </label>
        {showEvidence && (
          <>
            <p className="rounded-lg bg-primary-50 p-3 text-sm text-primary-900">
              Chỉ ghi nhận bằng chứng của một khoản hoàn thực tế đã được thực hiện bên ngoài hệ
              thống theo quy trình được duyệt. Không gọi nhà cung cấp hoặc chuyển tiền. Không nhập
              số tài khoản, thông tin khách hàng hay thông tin xác thực.
            </p>
            <label className={fieldStyle}>
              Nguồn chứng từ
              <select
                {...form.register('evidenceSource')}
                className={selectStyle}
                aria-label="Nguồn chứng từ"
              >
                <option value="" disabled>
                  Chọn nguồn chứng từ
                </option>
                {Object.entries(evidenceSourceLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldStyle}>
              Thời điểm hoàn thực tế (kèm múi giờ)
              <Input
                {...form.register('actualTransferAt')}
                maxLength={40}
                placeholder="2026-12-25T09:15:00+07:00"
              />
              <span className="block text-xs font-normal text-muted">
                Nhập ISO 8601 đúng theo chứng từ, gồm giây và múi giờ (hoặc Z cho UTC); không dùng
                thời điểm nhập liệu hay xác minh thay thế.
              </span>
            </label>
            <label className={fieldStyle}>
              Bí danh tài khoản đối soát (không chứa số tài khoản)
              <Input
                {...form.register('settlementAccount')}
                required
                maxLength={100}
                placeholder="Bí danh đã được phê duyệt"
              />
            </label>
            <label className={fieldStyle}>
              Tham chiếu khoản hoàn thực tế duy nhất
              <Input
                {...form.register('settlementReference')}
                required
                maxLength={100}
                placeholder="Không dùng mã lô gộp"
              />
            </label>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className={fieldStyle}>
                Tiền tệ gốc đối soát
                <Input
                  {...form.register('settlementCurrency')}
                  required
                  maxLength={3}
                  readOnly={!replay}
                />
              </label>
              <label className={fieldStyle}>
                Số tiền từ chứng từ
                <Input {...form.register('settlementAmount')} required inputMode="decimal" />
              </label>
            </div>
          </>
        )}
        {(showEvidence || showRelease) && (
          <label className={fieldStyle}>
            {showRelease ? 'Mã chứng từ xác minh không ghi nợ' : 'Tham chiếu chứng từ đã lược bỏ'}
            <Input
              {...form.register('evidenceRef')}
              required
              maxLength={200}
              placeholder="Chỉ nhập mã tham chiếu đã lược bỏ"
            />
          </label>
        )}
        {action === 'begin' && (
          <p className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
            Bước này chỉ ghi nhận bắt đầu xử lý thủ công; không thực hiện hoàn tiền hay gọi nhà cung
            cấp.
          </p>
        )}
        {action === 'verify' && item && (
          <div className="space-y-2 rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
            <p>
              Xác nhận bằng chứng đã lưu trên đúng revision của yêu cầu. Việc ghi nhận đã xác minh
              không gửi lệnh chuyển tiền.
            </p>
            <dl className="space-y-1 [overflow-wrap:anywhere]">
              <div>
                <dt className="font-medium">Bí danh tài khoản đối soát</dt>
                <dd>{item.settlementAccount}</dd>
              </div>
              <div>
                <dt className="font-medium">Tham chiếu khoản hoàn</dt>
                <dd>{item.settlementReference}</dd>
              </div>
              <div>
                <dt className="font-medium">Số tiền và tiền tệ đối soát</dt>
                <dd>{refundMoney(item.settlementAmount, item.settlementCurrency)}</dd>
              </div>
              <div>
                <dt className="font-medium">Mã chứng từ</dt>
                <dd>{item.evidenceRef}</dd>
              </div>
              <div>
                <dt className="font-medium">Nguồn chứng từ đã lưu</dt>
                <dd>{evidenceSourceLabel(item.evidenceSource)}</dd>
              </div>
              <div>
                <dt className="font-medium">
                  Backend quan sát bằng chứng thu tiền (không phải thời điểm thu thực tế)
                </dt>
                <dd>{evidenceTime(item.collectionObservedAt)}</dd>
              </div>
              <div>
                <dt className="font-medium">Thời điểm phê duyệt do Backend ghi nhận</dt>
                <dd>{evidenceTime(item.approvedAt)}</dd>
              </div>
              <div>
                <dt className="font-medium">Thời điểm hoàn thực tế (múi giờ chứng từ)</dt>
                <dd>{evidenceTime(item.actualTransferAt)}</dd>
              </div>
              <div>
                <dt className="font-medium">Thời điểm ghi nhận chứng từ</dt>
                <dd>{evidenceTime(item.evidenceRecordedAt)}</dd>
              </div>
              <div>
                <dt className="font-medium">Thời điểm xác minh</dt>
                <dd>{evidenceTime(item.verifiedAt)}</dd>
              </div>
              <div>
                <dt className="font-medium">Phiên bản chứng từ</dt>
                <dd>{item.evidenceRevision || 'Chưa có dữ liệu'}</dd>
              </div>
              <div>
                <dt className="font-medium">Phiên bản yêu cầu đang xác minh</dt>
                <dd>{item.writeVersion}</dd>
              </div>
            </dl>
          </div>
        )}
        {showRelease && (
          <p className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
            Chỉ giải phóng hạn mức khi đã có bằng chứng độc lập xác nhận không ghi nợ. Kết quả chưa
            xác định vẫn phải giữ hạn mức.
          </p>
        )}
        {action === 'mark-unknown' && (
          <p className="rounded-lg bg-warning-50 p-3 text-sm text-warning-900">
            Không xác nhận đã hoàn, không tự thử lại hoặc giải phóng hạn mức.
          </p>
        )}
        {(showEvidence || showRelease || action === 'verify') && (
          <label className="flex items-start gap-2 rounded-lg border border-line p-3 text-sm font-medium">
            <input type="checkbox" {...form.register('confirmed')} className="mt-1" required />
            <span>
              {showRelease
                ? 'Tôi đã xác minh độc lập bằng chứng xác nhận không ghi nợ.'
                : action === 'verify'
                  ? 'Tôi đã kiểm chứng độc lập đúng một giao dịch hoàn, số tiền, tiền tệ, nguồn và thời điểm trên bằng chứng đã lưu.'
                  : 'Chứng từ tương ứng duy nhất một giao dịch hoàn thực tế, không phải mã lô hoặc nhiều yêu cầu gộp.'}
            </span>
          </label>
        )}
        {action === 'verify' && (
          <div className="space-y-2">
            <p className="text-sm text-muted">
              Chưa có thời điểm thu tiền thực tế đáng tin cậy kèm múi giờ từ nguồn hệ thống. Mốc
              Backend quan sát chỉ chứng minh bằng chứng thu tiền đã tồn tại trước phê duyệt, không
              thay thế thời điểm giao dịch thực tế. Phải kiểm tra chứng từ nguồn; nếu thiếu hoặc mâu
              thuẫn, dừng xác minh, giữ nguyên chứng từ và hạn mức.
            </p>
            <label className="flex items-start gap-2 rounded-lg border border-line p-3 text-sm font-medium">
              <input
                type="checkbox"
                {...form.register('confirmedCollectionBeforeTransfer')}
                className="mt-1"
              />
              <span>
                Tôi đã kiểm chứng chứng từ nguồn xác nhận thu tiền trước hoặc tại lúc phê duyệt, và
                hoàn tiền sau hoặc tại lúc phê duyệt.
              </span>
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded bg-danger-50 px-3 py-2 text-sm text-danger-800">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
