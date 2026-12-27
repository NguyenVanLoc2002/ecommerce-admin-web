import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError } from '@/shared/types/api.types';
import { RETURN_POLICY_LABELS } from '@/shared/types/returnPolicy';
import { toast } from '@/shared/stores/uiStore';
import { requireProductWrite, useProductWriteAccess } from '../hooks/useProductWriteAccess';
import { productService } from '../services/productService';
import type { Product, ProductResetPreview } from '../types/product.types';
import { policySourceLabel } from '../utils/returnPolicySource';

export function ProductResetPolicy({ product, disabled, onSaved }: { product: Product; disabled?: boolean; onSaved: () => void }) {
  const [preview, setPreview] = useState<ProductResetPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const locked = useRef(false);
  const canWrite = useProductWriteAccess();
  const client = useQueryClient();
  async function inspect() {
    if (!canWrite || disabled || locked.current) return;
    locked.current = true;
    setOpen(true);
    setBusy(true);
    setBlocked(false);
    setPreview(null);
    setError('');
    try {
      const result = await productService.resetPreview(product.id);
      if (result.rawReturnPolicy === null) throw new Error('Sản phẩm đã không còn cấu hình riêng.');
      setPreview(result);
    } catch {
      setBlocked(true);
      setError('Không tải được bản xem trước. Đóng và tải lại sản phẩm.');
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  async function save() {
    if (!preview || !canWrite || disabled || blocked || locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await requireProductWrite();
      const saved = await productService.resetPolicy(product.id, { writeVersion: preview.writeVersion, dependencyRevision: preview.dependencyRevision });
      if (saved.id !== product.id || saved.rawReturnPolicy !== null || !saved.writeVersion ||
          saved.effectiveReturnPolicy !== preview.resetEffectiveReturnPolicy) throw new Error('Không xác minh được kết quả.');
      client.setQueryData(queryKeys.products.detail(product.id), saved);
      toast.success('Đã bỏ cấu hình riêng và áp dụng chính sách kế thừa.');
      setOpen(false);
      onSaved();
    } catch (cause) {
      setBlocked(true);
      setError(cause instanceof AppError && cause.code === 'CONCURRENT_MODIFICATION'
        ? 'Sản phẩm hoặc danh mục đã thay đổi. Đóng và xem trước lại trước khi xác nhận.'
        : 'Không xác minh được kết quả hoặc quyền ghi. Đóng và kiểm tra trạng thái đã lưu trước khi thực hiện lại.');
    } finally {
      void client.invalidateQueries({ queryKey: queryKeys.products.lists() });
      void client.invalidateQueries({ queryKey: queryKeys.products.detail(product.id) });
      setBusy(false);
      locked.current = false;
    }
  }
  if (!product.writeVersion || !product.dependencyRevision || product.rawReturnPolicy == null || !canWrite) {
    // Keep the open dialog mounted during permission or data changes, fail closed on confirm.
    if (!open) return null;
  }
  return <>
    <Button type="button" variant="secondary" disabled={disabled || !canWrite || product.rawReturnPolicy == null} onClick={() => void inspect()}>Đặt lại theo danh mục</Button>
    <Modal open={open} onClose={() => setOpen(false)} closeDisabled={busy} title="Đặt lại chính sách đổi trả"
      footer={<><Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Đóng</Button>
        <Button type="button" isLoading={busy} disabled={!preview || blocked || !canWrite || disabled} onClick={() => void save()}>Xác nhận đặt lại</Button></>}>
      {error && <p role="alert" className="mb-3 text-sm text-danger-700">{error}</p>}
      {busy && !preview && <p role="status">Đang tải bản xem trước…</p>}
      {preview && <div className="space-y-3 break-words text-sm">
        <p>Chính sách riêng: {preview.rawReturnPolicy ? RETURN_POLICY_LABELS[preview.rawReturnPolicy] : 'Không có'} → Không có cấu hình riêng</p>
        <p>Hiệu lực trước: {RETURN_POLICY_LABELS[preview.effectiveReturnPolicy]} · {policySourceLabel(preview.returnPolicySource, preview.returnPolicyCategoryIds, product.categories)}</p>
        <p>Hiệu lực sau: {RETURN_POLICY_LABELS[preview.resetEffectiveReturnPolicy]} · {policySourceLabel(preview.resetReturnPolicySource, preview.resetReturnPolicyCategoryIds, product.categories)}</p>
        <p className="text-muted">Không thay đổi chính sách danh mục hoặc đơn hàng đã đặt.</p>
      </div>}
    </Modal>
  </>;
}
