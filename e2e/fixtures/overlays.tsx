import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Modal } from '@/shared/components/ui/Modal';
import '@/index.css';

export function OverlayFixture() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setDrawerOpen(true)}>Mở bộ lọc</Button>
      <Drawer open={drawerOpen} title="Bộ lọc" onClose={() => setDrawerOpen(false)}>
        <Button onClick={() => setModalOpen(true)}>Mở xác nhận</Button>
      </Drawer>
      <Modal
        open={modalOpen}
        title="Xác nhận thay đổi"
        onClose={() => setModalOpen(false)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Quay lại phần cấu hình</Button>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Hủy toàn bộ thay đổi chưa lưu</Button>
            <Button onClick={() => setModalOpen(false)}>Xác nhận và áp dụng thay đổi</Button>
          </>
        }
      >
        <div style={{ minHeight: 600 }}>
          <label htmlFor="reason">Lý do thay đổi</label>
          <textarea id="reason" className="block w-full rounded-md border border-control" />
        </div>
      </Modal>
    </>
  );
}

const container = document.getElementById('fixture');
if (!container) throw new Error('Missing overlay fixture root');
createRoot(container).render(<OverlayFixture />);
