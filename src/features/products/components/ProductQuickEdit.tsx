import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { Input } from '@/shared/components/ui/Input';
import { AppError } from '@/shared/types/api.types';
import { toast } from '@/shared/stores/uiStore';
import { requireProductWrite, useProductWriteAccess } from '../hooks/useProductWriteAccess';
import { productService } from '../services/productService';
import type { ProductListItem, ProductQuickEditRequest } from '../types/product.types';

export function ProductQuickEdit({ product, onClose }: { product: ProductListItem; onClose: () => void }) {
  // Retain the exact version of the original displayed record, not an updated list prop.
  const [snapshot] = useState(product);
  const [name, setName] = useState(snapshot.name);
  const [featured, setFeatured] = useState(snapshot.featured);
  const [review, setReview] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const canWrite = useProductWriteAccess();
  const client = useQueryClient();
  const changed = name.trim() !== snapshot.name || featured !== snapshot.featured;
  const valid = name.trim().length > 0 && name.trim().length <= 255 && changed;

  async function save() {
    if (locked.current || !valid || !snapshot.writeVersion || !canWrite || blocked || !review) return;
    locked.current = true;
    setBusy(true);
    try {
      await requireProductWrite();
      const request: ProductQuickEditRequest = { writeVersion: snapshot.writeVersion,
        ...(name.trim() !== snapshot.name ? { name: name.trim() } : {}),
        ...(featured !== snapshot.featured ? { featured } : {}) };
      const saved = await productService.quickEdit(snapshot.id, request);
      if (saved.id !== snapshot.id || !saved.writeVersion || saved.name !== name.trim() || saved.featured !== featured) {
        throw new Error('Không xác minh được kết quả lưu.');
      }
      client.setQueryData(queryKeys.products.detail(snapshot.id), saved);
      toast.success('Đã cập nhật sản phẩm.');
      onClose();
    } catch (cause) {
      setBlocked(true);
      setError(cause instanceof AppError && cause.code === 'CONCURRENT_MODIFICATION'
        ? 'Sản phẩm đã thay đổi. Đóng hộp thoại và mở lại từ dữ liệu mới nhất.'
        : 'Không xác minh được kết quả hoặc quyền ghi. Hãy đóng hộp thoại và kiểm tra dữ liệu mới nhất trước khi thực hiện lại.');
    } finally {
      void client.invalidateQueries({ queryKey: queryKeys.products.lists() });
      void client.invalidateQueries({ queryKey: queryKeys.products.detail(snapshot.id) });
      locked.current = false;
      setBusy(false);
    }
  }

  return <Modal open title="Chỉnh sửa nhanh sản phẩm" onClose={onClose} closeDisabled={busy}
    footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Đóng</Button>
      {!review ? <Button disabled={!valid || !canWrite || blocked} onClick={() => setReview(true)}>Xem lại</Button>
      : <><Button variant="secondary" disabled={busy || blocked} onClick={() => setReview(false)}>Quay lại</Button>
        <Button isLoading={busy} disabled={!valid || !canWrite || blocked} onClick={() => void save()}>Xác nhận lưu</Button></>}</>}>
    {error && <p role="alert" className="mb-3 text-sm text-danger-700">{error}</p>}
    {!canWrite && <p role="status" className="mb-3 text-sm text-muted">Bạn chưa có quyền chỉnh sửa hiện hành.</p>}
    {review ? <dl className="space-y-3 break-words text-sm">
      <div><dt>Tên sản phẩm</dt><dd>{snapshot.name} → {name.trim()}</dd></div>
      <div><dt>Nổi bật</dt><dd>{snapshot.featured ? 'Có' : 'Không'} → {featured ? 'Có' : 'Không'}</dd></div>
    </dl> : <div className="space-y-4">
      <label className="block text-sm">Tên sản phẩm<Input value={name} onChange={e => setName(e.target.value)} maxLength={255} /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} /> Nổi bật</label>
    </div>}
  </Modal>;
}
